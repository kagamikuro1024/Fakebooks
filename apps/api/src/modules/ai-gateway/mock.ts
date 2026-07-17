import { IAiGateway, ChatRequestPayload, ChatResponseData, ChatImageInput } from './types';
import prisma from '../../lib/prisma';
import { ProductDTO } from '@fakebook/shared';

export const mockAiGateway: IAiGateway = {
  async chat(payload: ChatRequestPayload): Promise<ChatResponseData> {
    const text = payload.message.text.trim();
    const textLower = text.toLowerCase();

    // Accent-insensitive normalization (bỏ dấu) so unaccented typing works too.
    const norm = (s: string) =>
      s
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'd')
        .toLowerCase();
    const normalized = norm(text);
    // Word-boundary match on the normalized text. Prevents false positives like
    // "khong" (không) matching the complaint keyword "hong", or "ten" matching "te".
    const hasWord = (kw: string) =>
      new RegExp(`(^|[^a-z0-9])${norm(kw)}([^a-z0-9]|$)`).test(normalized);
    const productChangeRe = /\b(?:(?:mua|lay|chon|xem|tim|kiem|doi)(?:\s+(?:sang|qua|lai))?\s+(?:cai|mau|mon|san pham|loai|hang)\s+khac|(?:cai|mau|mon|san pham|loai|hang)\s+khac|khong\s+(?:lay|chot|mua|thich|ung))\b/;
    const bareOrderRejectionRe = /^(?:khong|ko|k|hong|thoi|bo qua|khong dau|khong can|khong nua|huy|huy don)(?:\s+(?:a|nha|nhe|shop|em|anh|chi))*$/;
    const wantsProductChange = productChangeRe.test(normalized);
    const rejectsActiveOrderChoice = Boolean(payload.businessRules.activeOrderWorkflow) && bareOrderRejectionRe.test(normalized);
    const isSmallTalk = /^(xin )?chao( shop| ban| em| anh| chi| ad)?$/.test(normalized)
      || /^(hi|hello|hey|alo|aloo)( shop| ban| em| anh| chi| ad)?$/.test(normalized)
      || /^(shop|em|ad|admin) oi$/.test(normalized)
      || /^(cam on|thanks|thank you|tks|ok|oke|okie|da|vang|uh|um|bye|tam biet)$/.test(normalized);

    if (wantsProductChange || rejectsActiveOrderChoice) {
      return {
        reply: 'Dạ được ạ. Mình muốn xem sang món nào, hay cho em xin tầm giá để em gợi ý lại cho đúng nhu cầu nhé?',
        confidence: 0.9,
        handoff: false,
        handoffReason: null,
        tags: [],
        retrievedProducts: [],
        debug: {
          intent: 'PRODUCT_CHANGE',
          retrievalQuery: text,
          model: 'mock-product-change-v1',
          latencyMs: 20,
        },
      };
    }

    // 1. Phone number detection
    const phoneRegex = /\b0\d{9}\b/;
    if (phoneRegex.test(text)) {
      return {
        reply: 'Dạ shop đã ghi nhận thông tin số điện thoại liên hệ của mình. Em sẽ chuyển ngay cuộc trò chuyện này cho nhân viên hỗ trợ gọi lại tư vấn trực tiếp cho mình nhé ạ.',
        confidence: 0.99,
        handoff: true,
        handoffReason: 'CUSTOMER_PHONE',
        tags: ['Cần chốt đơn'],
        retrievedProducts: [],
      };
    }

    if (isSmallTalk) {
      const isThanks = /^(cam on|thanks|thank you|tks)$/.test(normalized);
      const isBye = /^(bye|tam biet)$/.test(normalized);
      return {
        reply: isThanks
          ? 'Dạ em cảm ơn mình ạ. Mình cần tìm món gia dụng nào thì nhắn em hỗ trợ ngay nha.'
          : isBye
            ? 'Dạ em chào mình ạ. Khi nào cần xem sản phẩm gia dụng thì mình nhắn em nhé.'
            : 'Dạ em chào mình ạ. Shop có nồi cơm, lò vi sóng, máy xay/ép, máy hút bụi, quạt... Mình đang cần món nào để em gợi ý nhanh nhé?',
        confidence: 0.92,
        handoff: false,
        handoffReason: null,
        tags: [],
        retrievedProducts: [],
        debug: {
          intent: 'GENERAL_CHAT',
          retrievalQuery: text,
          model: 'mock-small-talk-v1',
          latencyMs: 20,
        },
      };
    }

    // 2. Ask human
    if (
      hasWord('gap nguoi') ||
      hasWord('nhan vien') ||
      hasWord('tu van vien that') ||
      hasWord('gap nguoi that')
    ) {
      return {
        reply: 'Dạ vâng ạ, em xin phép tạm dừng chế độ tự động và chuyển cuộc trò chuyện này cho anh/chị nhân viên tư vấn hỗ trợ mình ngay bây giờ nhé.',
        confidence: 0.95,
        handoff: true,
        handoffReason: 'ASK_HUMAN',
        tags: ['Yêu cầu gặp NV'],
        retrievedProducts: [],
      };
    }

    // 3. Order intent
    if (
      hasWord('dat') ||
      hasWord('dat hang') ||
      hasWord('mua') ||
      hasWord('chot don') ||
      hasWord('lay hang') ||
      hasWord('order')
    ) {
      if (payload.businessRules.allowCreateOrder) {
        return {
          reply: 'Dạ em hỗ trợ mình lên đơn được ạ. Em cần xác nhận sản phẩm, số điện thoại và địa chỉ giao hàng trước khi tạo đơn nhé.',
          confidence: 0.98,
          handoff: false,
          handoffReason: null,
          tags: ['Cần chốt đơn'],
          retrievedProducts: [],
          debug: {
            intent: 'ORDER_INTENT',
            orderWorkflow: 'collect_slots',
            model: 'mock-order-workflow',
            latencyMs: 30,
          },
        };
      }
      return {
        reply: 'Dạ, em thấy mình đang có nhu cầu đặt mua sản phẩm. Em xin phép chuyển thông tin này cho bộ phận bán hàng hỗ trợ lên đơn nhanh nhất cho mình ạ.',
        confidence: 0.98,
        handoff: true,
        handoffReason: 'ORDER_INTENT',
        tags: ['Cần chốt đơn'],
        retrievedProducts: [],
      };
    }

    // 4. Complaint
    if (
      hasWord('khieu nai') ||
      hasWord('lua dao') ||
      hasWord('lua') ||
      hasWord('hong') ||
      hasWord('te') ||
      hasWord('qua te') ||
      hasWord('buc') ||
      hasWord('buc minh')
    ) {
      return {
        reply: 'Dạ shop rất tiếc vì trải nghiệm không tốt của mình ạ. Em xin chuyển ngay cuộc trò chuyện này cho quản lý cửa hàng hỗ trợ giải quyết khiếu nại của mình ngay lập tức.',
        confidence: 0.99,
        handoff: true,
        handoffReason: 'COMPLAINT',
        tags: ['Khiếu nại'],
        retrievedProducts: [],
      };
    }

    // 5. Product search & recommendations
    let matchedProducts = await prisma.product.findMany({
      orderBy: [{ createdAt: 'desc' }],
    });

    const keywords = [
      'noi com', 'nồi cơm', 'lo vi song', 'lò vi sóng', 'quat', 'quạt', 
      'bosch', 'cuckoo', 'toshiba', 'sharp', 'philips', 'lg', 'may say', 
      'máy sấy', 'may rua bat', 'máy rửa bát', 'noi chien', 'nồi chiên'
    ];
    
    const matchingKeywords = keywords.filter(kw => textLower.includes(kw.toLowerCase().trim()));
    
    if (matchingKeywords.length > 0) {
      matchedProducts = matchedProducts.filter(p => {
        const nameLower = p.name.toLowerCase();
        const brandLower = (p.brand || '').toLowerCase();
        const descLower = (p.description || '').toLowerCase();
        const codeLower = p.productCode.toLowerCase();
        
        return matchingKeywords.some(kw => {
          const kwClean = kw.toLowerCase().trim();
          return nameLower.includes(kwClean) || brandLower.includes(kwClean) || descLower.includes(kwClean) || codeLower.includes(kwClean);
        });
      });
    } else {
      const words = textLower.split(/\s+/).filter(w => w.length > 2);
      if (words.length > 0) {
        matchedProducts = matchedProducts.filter(p => {
          const nameLower = p.name.toLowerCase();
          return words.some(w => nameLower.includes(w));
        });
      } else {
        matchedProducts = [];
      }
    }

    // Ưu tiên sản phẩm "Còn hàng" lên đầu (Blueprint §10.5 / Contract §8.10).
    matchedProducts.sort(
      (a, b) => (a.status === 'Còn hàng' ? 0 : 1) - (b.status === 'Còn hàng' ? 0 : 1)
    );

    const finalProducts = matchedProducts.slice(0, 3).map(p => ({
      id: p.id,
      productCode: p.productCode,
      name: p.name,
      imageUrl: p.imageUrl,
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
    }));

    if (finalProducts.length > 0) {
      const productListText = finalProducts
        .map(p => `- ${p.name} (Giá sau giảm: ${p.finalPrice?.toLocaleString('vi-VN')}đ, Tình trạng: ${p.status})`)
        .join('\n');
      
      const reply = `Dạ shop hiện đang cung cấp sản phẩm phù hợp với nhu cầu của mình:\n${productListText}\n\nAnh/chị xem qua có ưng ý mẫu nào không để trợ lý tư vấn chi tiết hơn nhé ạ!`;

      return {
        reply,
        confidence: 0.90,
        handoff: false,
        handoffReason: null,
        tags: [],
        retrievedProducts: finalProducts,
        debug: {
          intent: 'PRODUCT_SEARCH',
          retrievalQuery: text,
          model: 'mock-gemini-flash',
          latencyMs: 150,
        },
      };
    }

    // 6. No match
    return {
      reply: 'Dạ, hiện tại trong danh mục sản phẩm của cửa hàng chưa có thông tin chính xác về yêu cầu của mình. Trợ lý xin phép chuyển cuộc trò chuyện cho nhân viên hỗ trợ giải đáp cụ thể hơn cho mình nhé ạ.',
      confidence: 0.40,
      handoff: true,
      handoffReason: 'OUT_OF_KB',
      tags: ['Ngoài dữ liệu'],
      retrievedProducts: [],
    };
  },

  async chatImage(_payload: ChatRequestPayload, _image: ChatImageInput): Promise<ChatResponseData> {
    // Mock không nhận diện ảnh — chuyển người thật để demo luồng. (Live mode dùng Gemini Vision.)
    return {
      reply: 'Dạ em đã nhận được ảnh của mình. Ở chế độ thử nghiệm em chưa nhận diện ảnh tự động được, em xin chuyển tư vấn viên kiểm tra giúp mình nhé ạ.',
      confidence: 0.4,
      handoff: true,
      handoffReason: 'OUT_OF_KB',
      tags: ['Ngoài dữ liệu'],
      retrievedProducts: [],
      debug: { intent: 'IMAGE_PRODUCT_SEARCH', model: 'mock' },
    };
  },
};
