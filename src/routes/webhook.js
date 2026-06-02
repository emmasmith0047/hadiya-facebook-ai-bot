import express from 'express';
import dotenv from 'dotenv';
import { supabase } from '../config/supabase.js';
import { 
  sendPublicCommentReply, 
  sendPrivateCommentReply, 
  sendInboxMessage, 
  hideComment 
} from '../services/facebook.js';
import { 
  classifyComment, 
  processChatMessage 
} from '../services/openai.js';

dotenv.config();

const router = express.Router();

// 1. GET Webhook Verification for Meta
router.get('/webhook', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  const verifyToken = process.env.FACEBOOK_VERIFY_TOKEN;

  if (mode && token) {
    if (mode === 'subscribe' && token === verifyToken) {
      console.log('✅ Webhook Verified Successfully!');
      return res.status(200).send(challenge);
    } else {
      console.warn('❌ Webhook verification failed. Tokens do not match.');
      return res.sendStatus(403);
    }
  }
  return res.sendStatus(400);
});

// 2. POST Webhook Events Processor
router.post('/webhook', async (req, res) => {
  const body = req.body;

  // Verify this is a page subscription event
  if (body.object === 'page') {
    // Process each entry in the event list
    for (const entry of body.entry) {
      
      // A. PROCESS COMMENTS (feed changes)
      if (entry.changes) {
        for (const change of entry.changes) {
          if (change.field === 'feed') {
            try {
              await handleCommentEvent(change.value);
            } catch (err) {
              console.error('❌ Error handling comment event:', err);
            }
          }
        }
      }

      // B. PROCESS INBOX MESSAGES (messaging events)
      if (entry.messaging) {
        for (const webhookEvent of entry.messaging) {
          try {
            await handleMessageEvent(webhookEvent);
          } catch (err) {
            console.error('❌ Error handling message event:', err);
          }
        }
      }

    }
    // Return 200 to Facebook to acknowledge receipt of event
    return res.status(200).send('EVENT_RECEIVED');
  }

  // Return 404 if event is not from a page subscription
  return res.sendStatus(404);
});

/**
 * Handle Feed Comments Webhook Logic
 */
async function handleCommentEvent(value) {
  // Only process if it is a new comment added
  if (value.item !== 'comment' || value.verb !== 'add') {
    return;
  }

  const commentId = value.comment_id;
  const commentText = value.message;
  const senderId = value.from?.id;
  const senderName = value.from?.name;

  // Skip if comment is empty or written by the page itself to prevent loops
  if (!commentText || senderId === process.env.FACEBOOK_PAGE_ID) {
    console.log(`📝 Skipped comment ${commentId} (Self-reply or empty).`);
    return;
  }

  console.log(`💬 Processing comment: "${commentText}" from user: ${senderName} (${senderId})`);

  // Analyze comment polarity using OpenAI/LLM
  const classification = await classifyComment(commentText);
  console.log(`📊 Comment Analysis Result:`, classification);

  if (classification.category === 'NEGATIVE') {
    // Hide negative, spam, or offensive comment
    console.log(`🛡️ Hiding negative comment ID: ${commentId}`);
    await hideComment(commentId);
    return;
  }

  if (classification.category === 'INQUIRY') {
    // Define the private message to send to the inbox
    const privateReplyMsg = `আসসালামু আলাইকুম ${senderName || 'সম্মানিত গ্রাহক'}।
আমাদের "হাদিয়া" পেইজে যোগাযোগ করার জন্য আপনাকে ধন্যবাদ।

আমাদের প্রধান প্রোডাক্ট: মুর্দা মশারি (মৃত ব্যক্তির শেষ গোসলের জন্য বিশেষ সম্মানজনক ঘের)। এটি সম্পূর্ণ পর্দা বজায় রাখে এবং আলো-বাতাস চলাচলের সুবিধা দেয়।

প্রাইসিং ও অফার:
১. প্রিমিয়াম মুর্দা মশারি: রেগুলার মূল্য ২৫০০ টাকা, বর্তমান অফার মূল্য ১৪৯৯ টাকা।
২. সুপার প্রিমিয়াম মুর্দা মশারি: মূল্য ১৭৯৯ টাকা (উন্নত ও দীর্ঘস্থায়ী ফেব্রিক)।

ডেলিভারি চার্জ:
- ঢাকার মধ্যে ১০০ টাকা।
- ঢাকার বাইরে ১৫০ টাকা।

অর্ডার করতে চাইলে অনুগ্রহ করে আপনার নাম, ফোন নাম্বার, ডেলিভারি ঠিকানা এবং কোন প্রোডাক্টটি নেবেন (প্রিমিয়াম নাকি সুপার প্রিমিয়াম) তা আমাদের ইনবক্সে লিখে দিন। আমাদের প্রতিনিধি অর্ডারটি কনফার্ম করবেন।`;

    // Attempt to send private reply DM first
    const privateRes = await sendPrivateCommentReply(commentId, privateReplyMsg);

    if (privateRes.success) {
      // If private message is sent, post standard public reply
      const publicReplyMsg = `আসসালামু আলাইকুম ${senderName || 'গ্রাহক'}, বিস্তারিত তথ্য আপনার ইনবক্সে পাঠানো হয়েছে। অনুগ্রহ করে চেক করুন।`;
      await sendPublicCommentReply(commentId, publicReplyMsg);
    } else {
      // If private reply fails (Facebook restriction/permission issue), reply publicly with contact details
      console.warn(`⚠️ Private reply failed for comment ${commentId}. Sending fallback public reply.`);
      const publicFallbackMsg = `দুঃখিত ${senderName || 'গ্রাহক'}, আমরা আপনাকে সরাসরি মেসেজ পাঠাতে পারছি না। অনুগ্রহ করে আমাদের পেইজে একটি মেসেজ দিন বা আমাদের হোয়াটসঅ্যাপ (+880 1950-942532) নাম্বারে যোগাযোগ করুন।`;
      await sendPublicCommentReply(commentId, publicFallbackMsg);
    }
  }
}

/**
 * Handle Inbox Messaging Webhook Logic
 */
async function handleMessageEvent(webhookEvent) {
  const senderId = webhookEvent.sender.id;
  const message = webhookEvent.message;

  // Ignore message if it is an echo (message sent by page itself) or doesn't have text
  if (!message || message.is_echo || !message.text) {
    return;
  }

  const messageText = message.text;
  console.log(`📩 Processing message from PSID ${senderId}: "${messageText}"`);

  // Default state for customer in case database is down/not configured
  let customerState = {
    id: senderId,
    customer_name: null,
    customer_phone: null,
    customer_address: null,
    order_status: 'browsing',
    live_agent_required: false
  };

  let hasSupabase = supabase !== null;

  // 1. Fetch or create customer record in Supabase
  if (hasSupabase) {
    try {
      const { data, error } = await supabase
        .from('conversations')
        .select('*')
        .eq('id', senderId)
        .single();

      if (error && error.code === 'PGRST116') {
        // Record not found, create new conversation state
        const { data: insertData, error: insertError } = await supabase
          .from('conversations')
          .insert([{ id: senderId, order_status: 'browsing', live_agent_required: false }])
          .select()
          .single();

        if (insertError) {
          console.error('❌ Supabase insert conversation error:', insertError);
        } else {
          customerState = insertData;
        }
      } else if (error) {
        console.error('❌ Supabase fetch conversation error:', error);
      } else {
        customerState = data;
      }
    } catch (err) {
      console.error('❌ Supabase database connection exception:', err);
    }
  }

  // 2. Check if human agent is already required
  if (customerState.live_agent_required) {
    console.log(`🧑‍💼 Live agent active for customer ${senderId}. Skipping AI automation.`);
    return;
  }

  // 3. Fetch recent message history for context (last 8 messages)
  let historyMessages = [];
  if (hasSupabase) {
    try {
      const { data: messagesData, error: messagesError } = await supabase
        .from('messages')
        .select('sender, text')
        .eq('psid', senderId)
        .order('created_at', { ascending: true })
        .limit(8);

      if (!messagesError && messagesData) {
        historyMessages = messagesData.map(m => ({
          role: m.sender === 'user' ? 'user' : 'assistant',
          content: m.text
        }));
      }
    } catch (err) {
      console.error('❌ Error fetching messages history:', err);
    }
  }

  // 4. Save incoming message to database
  if (hasSupabase) {
    try {
      await supabase
        .from('messages')
        .insert([{ psid: senderId, sender: 'user', text: messageText }]);
    } catch (err) {
      console.error('❌ Error saving user message:', err);
    }
  }

  // 5. Send data to OpenAI for AI response and Sales Funnel tracking
  const aiResult = await processChatMessage(
    historyMessages,
    messageText,
    {
      name: customerState.customer_name,
      phone: customerState.customer_phone,
      address: customerState.customer_address,
      order_status: customerState.order_status
    }
  );

  console.log(`🤖 OpenAI Chat Response for ${senderId}:`, aiResult);

  // 6. Update client state & order info in Database based on LLM outputs
  if (hasSupabase) {
    try {
      const updatePayload = {
        order_status: aiResult.order_status || customerState.order_status
      };

      if (aiResult.live_agent_required) {
        updatePayload.live_agent_required = true;
      }

      // Update details only if LLM extracted new values
      if (aiResult.extracted_details?.name) {
        updatePayload.customer_name = aiResult.extracted_details.name;
      }
      if (aiResult.extracted_details?.phone) {
        updatePayload.customer_phone = aiResult.extracted_details.phone;
      }
      if (aiResult.extracted_details?.address) {
        updatePayload.customer_address = aiResult.extracted_details.address;
      }

      const { error: updateError } = await supabase
        .from('conversations')
        .update(updatePayload)
        .eq('id', senderId);

      if (updateError) {
        console.error('❌ Supabase update conversation state error:', updateError);
      }
    } catch (err) {
      console.error('❌ Error updating conversations table:', err);
    }
  }

  // 7. Store unanswered questions for Admin dashboard review
  if (aiResult.is_unanswered && hasSupabase) {
    try {
      const { error: unansweredError } = await supabase
        .from('unanswered_questions')
        .insert([{ psid: senderId, question: messageText, status: 'pending' }]);

      if (unansweredError) {
        console.error('❌ Supabase insert unanswered question error:', unansweredError);
      }
    } catch (err) {
      console.error('❌ Error saving unanswered question:', err);
    }
  }

  // 8. Save bot's reply to database
  if (hasSupabase) {
    try {
      await supabase
        .from('messages')
        .insert([{ psid: senderId, sender: 'bot', text: aiResult.reply_text }]);
    } catch (err) {
      console.error('❌ Error saving bot message:', err);
    }
  }

  // 9. Send response back to customer using Meta Send API
  await sendInboxMessage(senderId, aiResult.reply_text);
}

export default router;
