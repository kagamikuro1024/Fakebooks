import { PrismaClient } from '@prisma/client';
import fs from 'fs';
import path from 'path';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Starting seed-demo...');

  // 1. Seed products from JSON file
  const jsonPath = path.join(__dirname, 'seed-demo-products.json');
  if (!fs.existsSync(jsonPath)) {
    throw new Error(`Seed products file not found at ${jsonPath}`);
  }

  const productsData = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));
  console.log(`📦 Seeding ${productsData.length} products into the database...`);

  for (const p of productsData) {
    await prisma.product.upsert({
      where: { productCode: p.productCode },
      update: {
        name: p.name,
        imageUrl: p.imageUrl,
        imageSource: p.imageSource,
        quantity: p.quantity,
        status: p.status,
        description: p.description,
        price: p.price,
        discountPercent: p.discountPercent,
        finalPrice: p.finalPrice,
        brand: p.brand,
        warranty: p.warranty,
        dimensions: p.dimensions,
        color: p.color,
        source: p.source,
        productUrl: p.productUrl,
        rawData: p.rawData,
      },
      create: {
        productCode: p.productCode,
        name: p.name,
        imageUrl: p.imageUrl,
        imageSource: p.imageSource,
        quantity: p.quantity,
        status: p.status,
        description: p.description,
        price: p.price,
        discountPercent: p.discountPercent,
        finalPrice: p.finalPrice,
        brand: p.brand,
        warranty: p.warranty,
        dimensions: p.dimensions,
        color: p.color,
        source: p.source,
        productUrl: p.productUrl,
        rawData: p.rawData,
      },
    });
  }

  // 2. Seed sample conversations
  await prisma.conversation.upsert({
    where: { id: 'c1111111-1111-1111-1111-111111111111' },
    update: {},
    create: {
      id: 'c1111111-1111-1111-1111-111111111111',
      fakeUserId: '1000000001',
      customerName: 'Nguyễn Văn A',
      status: 'BOT',
      lastMessage: 'Shop có nồi cơm điện Toshiba không?',
      messages: {
        create: [
          {
            senderType: 'CUSTOMER',
            content: 'Chào shop, mình muốn tìm hiểu sản phẩm.',
            messageType: 'text',
          },
          {
            senderType: 'AI',
            content: 'Dạ chào anh/chị! Em là trợ lý ảo của shop. Shop có thể giúp gì cho anh/chị ạ?',
            messageType: 'text',
          },
          {
            senderType: 'CUSTOMER',
            content: 'Shop có nồi cơm điện Toshiba không?',
            messageType: 'text',
          },
        ],
      },
    },
  });

  await prisma.conversation.upsert({
    where: { id: 'c2222222-2222-2222-2222-222222222222' },
    update: {},
    create: {
      id: 'c2222222-2222-2222-2222-222222222222',
      fakeUserId: '1000000002',
      customerName: 'Trần Thị B',
      status: 'HUMAN',
      handoffReason: 'ORDER_INTENT',
      lastMessage: '0912345678, tư vấn lò vi sóng LG giúp mình nha',
      messages: {
        create: [
          {
            senderType: 'CUSTOMER',
            content: 'Chào shop, mình cần tư vấn lò vi sóng LG.',
            messageType: 'text',
          },
          {
            senderType: 'AI',
            content: 'Dạ, hiện shop đang bán Lò vi sóng LG MH6535GID 25 lít giá sau giảm là 3.285.000đ ạ. Sản phẩm này đang tạm hết hàng, anh/chị có muốn đặt trước không ạ?',
            messageType: 'text',
          },
          {
            senderType: 'CUSTOMER',
            content: '0912345678, tư vấn lò vi sóng LG giúp mình nha',
            messageType: 'text',
          },
          {
            senderType: 'SYSTEM',
            content: 'Cuộc trò chuyện đã được chuyển cho tư vấn viên hỗ trợ (Lý do: Số điện thoại khách hàng).',
            messageType: 'text',
          },
        ],
      },
    },
  });

  await prisma.conversation.upsert({
    where: { id: 'c3333333-3333-3333-3333-333333333333' },
    update: {},
    create: {
      id: 'c3333333-3333-3333-3333-333333333333',
      fakeUserId: '1000000003',
      customerName: 'Lê Văn C',
      status: 'PAUSED',
      handoffReason: 'AI_SERVER_ERROR',
      lastMessage: 'Máy rửa bát Bosch giá bao nhiêu vậy shop?',
      messages: {
        create: [
          {
            senderType: 'CUSTOMER',
            content: 'Máy rửa bát Bosch giá bao nhiêu vậy shop?',
            messageType: 'text',
          },
          {
            senderType: 'SYSTEM',
            content: 'Trợ lý AI tạm thời ngừng hoạt động do lỗi hệ thống. Tư vấn viên đã được thông báo.',
            messageType: 'text',
          },
        ],
      },
    },
  });

  console.log('🌱 Database seeded with 90 products and conversations successfully!');
}

main()
  .catch((e) => {
    console.error('❌ Error seeding database:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
