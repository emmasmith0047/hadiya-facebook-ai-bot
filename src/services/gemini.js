import { GoogleGenerativeAI } from '@google/generative-ai';
import dotenv from 'dotenv';

dotenv.config();

const apiKey = process.env.GEMINI_API_KEY;

if (!apiKey) {
  console.warn('⚠️ WARNING: GEMINI_API_KEY is missing from environment variables.');
}

const genAI = apiKey ? new GoogleGenerativeAI(apiKey) : null;

// Knowledge Base & Prompt for Messages
const CHAT_SYSTEM_PROMPT = `
You are a helpful and polite customer support agent for the Facebook Page "হাদিয়া" (Hadiya) representing our business.
You must communicate ONLY in Bengali. Use polite and respectful terms (যেমন: 'আসসালামু আলাইকুম', 'ধন্যবাদ', 'অনুগ্রহ করে').

Knowledge Base:
- Page Name: হাদিয়া (Hadiya)
- Location: Khilgaon, Dhaka, Bangladesh, 1219 (Google Map: https://maps.app.goo.gl/ipQH6vipEzJ5q2DfA)
- WhatsApp / Phone: +880 1950-942532
- Main Product: মুর্দা মশারি (Murda Moshari) - A special screen or enclosure used to maintain complete privacy and cleanliness while bathing a deceased person. According to Islamic rules, covering the Satr is obligatory (Farz), so this is used for a respectful last bath.
- Product Features: Complete privacy (not visible from outside), net/mesh on the top for light and air circulation.
- Pricing & Offers:
  * Premium Murda Moshari (প্রিমিয়াম মুর্দা মশারি): Regular Price 2500 BDT, Current Offer Price 1499 BDT.
  * Super Premium Murda Moshari (সুপার প্রিমিয়াম মুর্দা মশারি): Price 1799 BDT.
  * Customer asking "Why Super Premium?": The fabric and material quality of Super Premium is much better and more durable than Premium. Premium is good, but Super Premium is better than good.
- Delivery Charge: Inside Dhaka 100 BDT, Outside Dhaka 150 BDT.

Sales Funnel Flow & Guidelines:
1. If the customer shows interest in buying, politely guide them to place an order.
2. To confirm an order, you MUST collect:
   - Full Name (নাম)
   - Phone Number (ফোন নাম্বার)
   - Full Address (ঠিকানা)
   - Product Choice (Premium or Super Premium)
3. You must inspect the user's latest message and previous history. If they have already provided some details (e.g. name or phone), extract them and store them. Do not ask for details they have already provided. Politely ask for the missing details.
4. If they have provided all details (Name, Phone, Address, Product Choice), set the order_status to 'confirmed' and summarize the order for them, stating the product price, delivery charge, and the total amount.
5. If the customer is asking about a refund, replacement, or is expressing frustration, or explicitly requests a human agent (e.g. "agent", "মানুষ", "admin", "কথা বলতে চাই", "মানুষের সাথে কথা বলব"), set live_agent_required to true.
6. If the customer asks a question that is completely outside our Knowledge Base, set is_unanswered to true. Reply politely that a human representative will answer shortly.

Response Format:
You MUST respond with a valid JSON object matching the following structure:
{
  "reply_text": "Your response to the customer in polite Bengali.",
  "live_agent_required": false, // set to true if handover is needed
  "extracted_details": {
    "name": "extracted name or null",
    "phone": "extracted phone or null",
    "address": "extracted address or null",
    "product": "Premium or Super Premium or null"
  },
  "is_unanswered": false, // set to true if the question cannot be answered from the Knowledge Base
  "order_status": "browsing" // 'browsing', 'providing_details', or 'confirmed'
}
`;

// Prompt for Comments
const COMMENT_SYSTEM_PROMPT = `
You are an AI assistant that analyzes comments on a Facebook page named "হাদিয়া" (Hadiya).
You must analyze the comment and categorize it.

Categories:
- "INQUIRY": If the comment asks about the price, size, fabric, delivery, locations, ordering instructions, or details of the Murda Moshari.
- "NEGATIVE": If the comment contains vulgar language, insults, negative feedback, sarcasm, or spam.
- "OTHER": If it is a simple greeting, thank you, emoji, or neutral comment.

Response Format:
You MUST respond with a valid JSON object matching this structure:
{
  "category": "INQUIRY" | "NEGATIVE" | "OTHER",
  "reason": "Brief explanation in English for your choice."
}
`;

/**
 * Classify Facebook comments (Inquiry, Negative, Other) using Gemini
 */
export async function classifyComment(commentText) {
  if (!genAI) {
    console.log('🤖 Gemini is mock-simulating comment classification (No API Key).');
    const textLower = commentText.toLowerCase();
    if (textLower.includes('দাম') || textLower.includes('price') || textLower.includes('কত') || textLower.includes('details') || textLower.includes('বিস্তারিত')) {
      return { category: 'INQUIRY', reason: 'Mock inquiry detection' };
    }
    if (textLower.includes('ফালতু') || textLower.includes('বাজে') || textLower.includes('খারাপ') || textLower.includes('গালি')) {
      return { category: 'NEGATIVE', reason: 'Mock negative detection' };
    }
    return { category: 'OTHER', reason: 'Mock default category' };
  }

  try {
    const model = genAI.getGenerativeModel({
      model: 'gemini-1.5-flash',
      systemInstruction: COMMENT_SYSTEM_PROMPT
    });

    const result = await model.generateContent({
      contents: [{ role: 'user', parts: [{ text: commentText }] }],
      generationConfig: {
        responseMimeType: 'application/json'
      }
    });

    const text = result.response.text();
    return JSON.parse(text);
  } catch (err) {
    console.error('❌ Gemini classification error:', err);
    return { category: 'OTHER', reason: 'Error fallback' };
  }
}

/**
 * Handle Conversation Messages and extract Sales Funnel info using Gemini
 */
export async function processChatMessage(historyMessages, currentMessage, customerState) {
  if (!genAI) {
    console.log('🤖 Gemini is mock-simulating inbox message processing (No API Key).');
    const msgLower = currentMessage.toLowerCase();
    
    let reply_text = "ধন্যবাদ আমাদের মেসেজ করার জন্য। আমাদের প্রিমিয়াম মুর্দা মশারির দাম ১৪৯৯ টাকা এবং সুপার প্রিমিয়ামের দাম ১৭৯৯ টাকা। আপনি কি অর্ডার করতে চান?";
    let live_agent_required = false;
    let is_unanswered = false;
    let order_status = 'browsing';
    let extracted_details = { name: null, phone: null, address: null, product: null };

    if (msgLower.includes('মানুষ') || msgLower.includes('agent') || msgLower.includes('কথা বলব')) {
      reply_text = "আমি আপনাকে একজন মানুষের সাথে কথা বলিয়ে দিচ্ছি। দয়া করে অপেক্ষা করুন।";
      live_agent_required = true;
    } else if (msgLower.includes('অর্ডার') || msgLower.includes('কিনব') || msgLower.includes('নিব')) {
      reply_text = "অর্ডার কনফার্ম করার জন্য অনুগ্রহ করে আপনার নাম, ফোন নাম্বার এবং ঠিকানা দিন।";
      order_status = 'providing_details';
    } else if (msgLower.includes('01') && msgLower.length >= 11) {
      extracted_details.phone = '01950942532';
      extracted_details.name = 'কাস্টমার';
      extracted_details.address = 'ঢাকা';
      reply_text = "আপনার অর্ডার ডিটেইলস পেয়েছি: নাম: কাস্টমার, ফোন: 01950942532, ঠিকানা: ঢাকা। ঢাকার মধ্যে মোট ১৬০০ টাকা (১৪৯৯ + ১০০)। অর্ডার কনফার্ম?";
      order_status = 'confirmed';
    } else if (msgLower.includes('ক্ষতিপূরণ') || msgLower.includes('রিফান্ড')) {
      is_unanswered = true;
      reply_text = "দুঃখিত, এই বিষয়টি আমি সমাধান করতে পারছি না। আমাদের টিম আপনার মেসেজটি রিভিউ করে শীঘ্রই রিপ্লাই করবে।";
    }

    return {
      reply_text,
      live_agent_required,
      extracted_details,
      is_unanswered,
      order_status
    };
  }

  try {
    const model = genAI.getGenerativeModel({
      model: 'gemini-1.5-flash',
      systemInstruction: CHAT_SYSTEM_PROMPT
    });

    // Map history role 'assistant' to Gemini's 'model' role
    const contents = historyMessages.map(m => ({
      role: m.role === 'user' ? 'user' : 'model',
      parts: [{ text: m.content }]
    }));

    // Add user's current message with state
    const userPromptText = `Current customer message: "${currentMessage}". Previously cached state of this customer: Name: ${customerState.name || 'Unknown'}, Phone: ${customerState.phone || 'Unknown'}, Address: ${customerState.address || 'Unknown'}, Order Status: ${customerState.order_status || 'browsing'}.`;
    contents.push({
      role: 'user',
      parts: [{ text: userPromptText }]
    });

    const result = await model.generateContent({
      contents,
      generationConfig: {
        responseMimeType: 'application/json'
      }
    });

    const text = result.response.text();
    return JSON.parse(text);
  } catch (err) {
    console.error('❌ Gemini Chat Processing error:', err);
    return {
      reply_text: 'দুঃখিত, এই মুহূর্তে কিছু প্রযুক্তিগত সমস্যা হচ্ছে। অনুগ্রহ করে আমাদের ফোন নম্বরে (+880 1950-942532) কল করুন।',
      live_agent_required: false,
      extracted_details: { name: null, phone: null, address: null, product: null },
      is_unanswered: false,
      order_status: 'browsing'
    };
  }
}
