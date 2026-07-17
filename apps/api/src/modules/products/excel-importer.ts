import ExcelJS from 'exceljs';
import fs from 'fs';
import path from 'path';
import prisma from '../../lib/prisma';

function normalizeHeader(header: string): string {
  if (!header) return '';
  return header
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}

export interface ImportResult {
  totalRows: number;
  imported: number;
  updated: number;
  failed: number;
  imagesExtracted: number;
  errors: string[];
}

export async function importExcel(buffer: any): Promise<ImportResult> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as any);
  
  const worksheet = workbook.worksheets[0];
  if (!worksheet) {
    throw new Error('Không tìm thấy worksheet nào trong file Excel');
  }

  const headerRow = worksheet.getRow(1);
  const headerMap: { [key: number]: string } = {};

  headerRow.eachCell((cell, colNumber) => {
    const headerText = cell.text;
    const normalized = normalizeHeader(headerText);
    
    if (normalized.includes('ma san pham')) headerMap[colNumber] = 'productCode';
    else if (normalized.includes('ten san pham')) headerMap[colNumber] = 'name';
    else if (normalized.includes('so luong')) headerMap[colNumber] = 'quantity';
    else if (normalized.includes('trang thai')) headerMap[colNumber] = 'status';
    else if (normalized.includes('mo ta')) headerMap[colNumber] = 'description';
    else if (normalized.includes('gia') && !normalized.includes('giam')) headerMap[colNumber] = 'price';
    else if (normalized.includes('giam gia')) headerMap[colNumber] = 'discountPercent';
    else if (normalized.includes('thuong hieu')) headerMap[colNumber] = 'brand';
    else if (normalized.includes('han bao hanh') || normalized.includes('bao hanh')) headerMap[colNumber] = 'warranty';
    else if (normalized.includes('kich thuoc')) headerMap[colNumber] = 'dimensions';
    else if (normalized.includes('mau sac')) headerMap[colNumber] = 'color';
    else if (normalized.includes('nguon')) headerMap[colNumber] = 'source';
    else if (normalized.includes('url san pham') || normalized.includes('duong dan')) headerMap[colNumber] = 'productUrl';
  });

  const errors: string[] = [];
  let totalRows = 0;
  let imported = 0;
  let updated = 0;
  let failed = 0;
  let imagesExtracted = 0;

  const rowToProductCodeMap = new Map<number, string>();
  const productsToUpsert: any[] = [];

  worksheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;

    totalRows++;
    const rowData: any = {};
    const rawDataMap: any = {};

    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      const field = headerMap[colNumber];
      const rawVal = cell.value;
      
      const headerCellText = headerRow.getCell(colNumber).text;
      rawDataMap[headerCellText || `col_${colNumber}`] = rawVal;

      if (!field) return;

      if (field === 'quantity') {
        const val = parseInt(String(rawVal).replace(/[^\d]/g, ''), 10);
        rowData[field] = isNaN(val) ? 0 : val;
      } else if (field === 'price') {
        if (rawVal === null || rawVal === undefined || rawVal === '') {
          rowData[field] = null;
        } else {
          const cleanStr = String(rawVal).replace(/[.,đđ\s]/gi, '');
          const val = parseFloat(cleanStr);
          rowData[field] = isNaN(val) ? null : val;
        }
      } else if (field === 'discountPercent') {
        if (rawVal === null || rawVal === undefined || rawVal === '') {
          rowData[field] = 0;
        } else {
          let val = parseFloat(String(rawVal));
          if (!isNaN(val)) {
            if (val > 0 && val < 1) {
              val = val * 100;
            }
            val = Math.max(0, Math.min(100, val));
            rowData[field] = val;
          } else {
            rowData[field] = 0;
          }
        }
      } else {
        rowData[field] = rawVal !== null && rawVal !== undefined ? String(cell.text || rawVal).trim() : null;
      }
    });

    if (!rowData.productCode || !rowData.name) {
      failed++;
      errors.push(`Dòng ${rowNumber}: Thiếu mã sản phẩm hoặc tên sản phẩm.`);
      return;
    }

    rowData.rawData = rawDataMap;
    rowToProductCodeMap.set(rowNumber - 1, rowData.productCode);
    productsToUpsert.push(rowData);
  });

  const storageDir = path.join(__dirname, '../../../storage/products');
  if (!fs.existsSync(storageDir)) {
    fs.mkdirSync(storageDir, { recursive: true });
  }

  const productImagesMap = new Map<string, { buffer: Buffer; ext: string }>();
  const excelImages = worksheet.getImages();

  for (const imgInfo of excelImages) {
    const nativeRow = imgInfo.range.tl.nativeRow;
    const nativeCol = imgInfo.range.tl.nativeCol;
    
    if (nativeCol === 2) {
      const productCode = rowToProductCodeMap.get(nativeRow);
      if (productCode) {
        const image = workbook.getImage(Number(imgInfo.imageId));
        if (image && image.buffer) {
          const ext = image.extension || 'jpeg';
          productImagesMap.set(productCode, { buffer: Buffer.from(image.buffer as any), ext });
          imagesExtracted++;
        }
      }
    }
  }

  // Fallback: if coordinate matching yields 0 images but workbook has media images,
  // map media images 1-to-1 to products in order
  const media = (workbook.model as any).media || [];
  if (imagesExtracted === 0 && media.length > 0) {
    const mediaImages = media.filter((m: any) => m.type === 'image');
    for (let i = 0; i < productsToUpsert.length; i++) {
      const product = productsToUpsert[i];
      const mediaImg = mediaImages[i];
      if (mediaImg && mediaImg.buffer) {
        const ext = mediaImg.extension || 'jpeg';
        productImagesMap.set(product.productCode, { buffer: Buffer.from(mediaImg.buffer), ext });
        imagesExtracted++;
      }
    }
  }

  for (const productFields of productsToUpsert) {
    if (productFields.price !== null && productFields.price !== undefined) {
      const price = Number(productFields.price);
      const discount = Number(productFields.discountPercent || 0);
      productFields.finalPrice = Math.round(price * (1 - discount / 100));
    } else {
      productFields.finalPrice = null;
    }

    const imageInfo = productImagesMap.get(productFields.productCode);
    if (imageInfo) {
      const filename = `${productFields.productCode}.${imageInfo.ext}`;
      const destPath = path.join(storageDir, filename);
      fs.writeFileSync(destPath, imageInfo.buffer);
      
      productFields.imageUrl = `/static/products/${filename}`;
      productFields.imageSource = 'EMBEDDED';
    } else {
      const rawImageVal = productFields.rawData?.['Hình ảnh'];
      if (rawImageVal && typeof rawImageVal === 'string' && rawImageVal.startsWith('http')) {
        productFields.imageUrl = rawImageVal;
        productFields.imageSource = 'URL';
      } else {
        productFields.imageUrl = null;
        productFields.imageSource = 'NONE';
      }
    }

    const existing = await prisma.product.findUnique({
      where: { productCode: productFields.productCode },
    });

    await prisma.product.upsert({
      where: { productCode: productFields.productCode },
      update: productFields,
      create: productFields,
    });

    if (existing) {
      updated++;
    } else {
      imported++;
    }
  }

  return {
    totalRows,
    imported,
    updated,
    failed,
    imagesExtracted,
    errors,
  };
}
