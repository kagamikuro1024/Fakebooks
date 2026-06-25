import { Router } from 'express';
import multer from 'multer';
import { Prisma } from '@prisma/client';
import { importExcel } from './excel-importer';
import { ok, fail } from '../../lib/response';
import prisma from '../../lib/prisma';
import { env } from '../../config/env';
import { aiGateway } from '../ai-gateway';

export const productsRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024,
  },
  fileFilter: (req, file, cb) => {
    const ext = file.originalname.split('.').pop()?.toLowerCase();
    if (ext !== 'xlsx') {
      return cb(new Error('Chỉ chấp nhận file Excel (.xlsx)'));
    }
    cb(null, true);
  },
});

productsRouter.post('/import', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return fail(res, 'MISSING_FILE', 'Vui lòng chọn file Excel để import.');
    }

    const result = await importExcel(req.file.buffer);
    return ok(res, result);
  } catch (error: any) {
    console.error('❌ Lỗi khi import file Excel:', error);
    return fail(res, 'IMPORT_FAILED', error.message || 'Có lỗi xảy ra trong quá trình import.');
  }
});

// GET /api/products - list, search, filter, sort
productsRouter.get('/', async (req, res) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;
    const search = req.query.search as string;
    const brand = req.query.brand as string;
    const status = req.query.status as string;
    const source = req.query.source as string;
    const sort = req.query.sort as string;

    const skip = (page - 1) * limit;
    const where: Prisma.ProductWhereInput = {};

    if (search) {
      where.OR = [
        { productCode: { contains: search, mode: 'insensitive' } },
        { name: { contains: search, mode: 'insensitive' } },
      ];
    }

    if (brand) {
      where.brand = { equals: brand, mode: 'insensitive' };
    }

    if (status) {
      where.status = { equals: status, mode: 'insensitive' };
    }

    if (source) {
      where.source = { equals: source, mode: 'insensitive' };
    }

    let orderBy: Prisma.ProductOrderByWithRelationInput = { createdAt: 'desc' };
    if (sort) {
      switch (sort) {
        case 'price_asc':
          orderBy = { finalPrice: 'asc' };
          break;
        case 'price_desc':
          orderBy = { finalPrice: 'desc' };
          break;
        case 'qty_asc':
          orderBy = { quantity: 'asc' };
          break;
        case 'qty_desc':
          orderBy = { quantity: 'desc' };
          break;
      }
    }

    const [products, total, brandsResult, sourcesResult] = await Promise.all([
      prisma.product.findMany({
        where,
        orderBy,
        skip,
        take: limit,
      }),
      prisma.product.count({ where }),
      prisma.product.findMany({
        select: { brand: true },
        distinct: ['brand'],
        where: { brand: { not: null } },
      }),
      prisma.product.findMany({
        select: { source: true },
        distinct: ['source'],
        where: { source: { not: null } },
      }),
    ]);

    const brands = brandsResult.map((b) => b.brand).filter(Boolean) as string[];
    const sources = sourcesResult.map((s) => s.source).filter(Boolean) as string[];

    return ok(res, {
      products,
      pagination: {
        page,
        limit,
        total,
      },
      brands,
      sources,
    });
  } catch (error: any) {
    console.error('❌ Lỗi khi lấy danh sách sản phẩm:', error);
    return fail(res, 'GET_PRODUCTS_FAILED', error.message || 'Có lỗi xảy ra.');
  }
});

// GET /api/products/:id
productsRouter.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const product = await prisma.product.findFirst({
      where: {
        OR: [
          { id },
          { productCode: id }
        ]
      },
    });

    if (!product) {
      return fail(res, 'PRODUCT_NOT_FOUND', 'Không tìm thấy sản phẩm.', 404);
    }

    return ok(res, product);
  } catch (error: any) {
    console.error('❌ Lỗi khi lấy chi tiết sản phẩm:', error);
    return fail(res, 'GET_PRODUCT_FAILED', error.message || 'Có lỗi xảy ra.');
  }
});

// DELETE /api/products/:id
productsRouter.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const product = await prisma.product.findFirst({
      where: {
        OR: [
          { id },
          { productCode: id }
        ]
      }
    });

    if (!product) {
      return fail(res, 'PRODUCT_NOT_FOUND', 'Không tìm thấy sản phẩm để xoá.', 404);
    }

    await prisma.product.delete({
      where: { id: product.id },
    });

    return ok(res, { message: 'Đã xoá sản phẩm thành công.' });
  } catch (error: any) {
    console.error('❌ Lỗi khi xoá sản phẩm:', error);
    return fail(res, 'DELETE_PRODUCT_FAILED', error.message || 'Có lỗi xảy ra.');
  }
});

// POST /api/products/sync-to-ai
productsRouter.post('/sync-to-ai', async (req, res) => {
  try {
    const products = await prisma.product.findMany();
    
    // Map products to send absolute imageUrls
    const formattedProducts = products.map((p) => {
      let absoluteImageUrl = p.imageUrl;
      if (absoluteImageUrl && absoluteImageUrl.startsWith('/')) {
        absoluteImageUrl = `${env.PUBLIC_BASE_URL}${absoluteImageUrl}`;
      }
      return {
        id: p.id,
        productCode: p.productCode,
        name: p.name,
        imageUrl: absoluteImageUrl,
        imageSource: p.imageSource as any,
        quantity: p.quantity,
        status: p.status,
        description: p.description,
        price: p.price ? Number(p.price) : null,
        discountPercent: p.discountPercent ? Number(p.discountPercent) : null,
        finalPrice: p.finalPrice ? Number(p.finalPrice) : null,
        brand: p.brand,
        warranty: p.warranty,
        dimensions: p.dimensions,
        color: p.color,
        source: p.source,
        productUrl: p.productUrl,
      };
    });

    const syncResult = await aiGateway.syncKb(formattedProducts);
    return ok(res, syncResult);
  } catch (error: any) {
    console.error('❌ Lỗi khi đồng bộ sản phẩm sang AI KB:', error);
    return fail(res, 'SYNC_TO_AI_FAILED', error.message || 'Có lỗi xảy ra.');
  }
});

export default productsRouter;
