import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  // Seed sample products
  const products = [
    {
      productCode: 'GDU0001',
      name: 'Nồi cơm điện Cuckoo 6.3 lít CR-3521S',
      quantity: 23,
      status: 'Còn hàng',
      price: 4390000,
      discountPercent: 12,
      finalPrice: 3863200,
      brand: 'Cuckoo',
      warranty: '24 tháng',
      dimensions: '47cm x 40cm x 32cm',
      color: 'Bạc',
      source: 'META.vn',
      productUrl: 'https://meta.vn/noi-com-dien-cuckoo-cr-3521s-6-3-lit-p31075',
      imageSource: 'NONE',
      description: 'Nồi cơm điện dung tích lớn thích hợp cho quán ăn, nhà hàng.',
    },
    {
      productCode: 'GDU0003',
      name: 'Nồi cơm điện cao tần Toshiba 1.8 lít RC-18IX1PV',
      quantity: 15,
      status: 'Còn hàng',
      price: 2990000,
      discountPercent: 15,
      finalPrice: 2541500,
      brand: 'Toshiba',
      warranty: '12 tháng',
      dimensions: '29cm x 36cm x 24cm',
      color: 'Đồng',
      source: 'META.vn',
      productUrl: 'https://meta.vn/noi-com-dien-cao-tan-toshiba-rc-18ix1pv-1-8-lit-p73385',
      imageSource: 'NONE',
      description: 'Nồi cơm điện cao tần IH giúp cơm chín đều, thơm ngon.',
    },
    {
      productCode: 'GDU0007',
      name: 'Nồi chiên không dầu Philips HD9252/90',
      quantity: 8,
      status: 'Còn hàng',
      price: 2590000,
      discountPercent: 20,
      finalPrice: 2072000,
      brand: 'Philips',
      warranty: '24 tháng',
      dimensions: '36cm x 26cm x 29cm',
      color: 'Đen',
      source: 'META.vn',
      productUrl: 'https://meta.vn/noi-chien-khong-dau-philips-hd9252-90-p79885',
      imageSource: 'NONE',
      description: 'Công nghệ Rapid Air giảm 90% lượng chất béo.',
    },
    {
      productCode: 'GDU0013',
      name: 'Lò vi sóng LG NeoChef MH6535GID 25 lít',
      quantity: 0,
      status: 'Hết hàng',
      price: 3650000,
      discountPercent: 10,
      finalPrice: 3285000,
      brand: 'LG',
      warranty: '12 tháng',
      dimensions: '47cm x 27cm x 38cm',
      color: 'Đen nhám',
      source: 'META.vn',
      productUrl: 'https://meta.vn/lo-vi-song-co-nuong-lg-mh6535gid-25-lit-p53235',
      imageSource: 'NONE',
      description: 'Công nghệ Smart Inverter nấu nướng nhanh, chín đều.',
    },
    {
      productCode: 'GDU0019',
      name: 'Máy rửa bát độc lập Bosch SMS4EVI14E',
      quantity: 4,
      status: 'Còn hàng',
      price: 21500000,
      discountPercent: 8,
      finalPrice: 19780000,
      brand: 'Bosch',
      warranty: '36 tháng',
      dimensions: '60cm x 60cm x 85cm',
      color: 'Inox',
      source: 'META.vn',
      productUrl: 'https://meta.vn/may-rua-bat-bosch-sms4evi14e-p83832',
      imageSource: 'NONE',
      description: 'Máy rửa bát độc lập nhập khẩu Đức cực kỳ êm ái.',
    },
  ];

  for (const p of products) {
    await prisma.product.upsert({
      where: { productCode: p.productCode },
      update: p,
      create: p,
    });
  }

  // Seed sample conversations
  // 1. BOT conversation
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

  // 2. HUMAN conversation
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

  // 3. PAUSED conversation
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

  console.log('🌱 Database seeded successfully!');
}

main()
  .catch((e) => {
    console.error('❌ Error seeding database:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
