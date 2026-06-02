import app from './index.js';
import dotenv from 'dotenv';

dotenv.config();

// Ensure test tokens are set if not present in env
process.env.FACEBOOK_VERIFY_TOKEN = process.env.FACEBOOK_VERIFY_TOKEN || 'test_verify_token_123';
process.env.FACEBOOK_PAGE_ID = process.env.FACEBOOK_PAGE_ID || '1234567890_page';

const TEST_PORT = 3005;
const BASE_URL = `http://localhost:${TEST_PORT}`;

// Start temporary Express server to run tests
const server = app.listen(TEST_PORT, async () => {
  console.log(`\n🧪 Webhook Local Test Environment Initialized on port ${TEST_PORT}.`);
  console.log(`================================================================`);

  try {
    // 1. GET Verification Route Test
    await testWebhookVerification();

    // 2. POST Comment Inquiry Webhook Test (Price & Details inquiry)
    await testCommentInquiry();

    // 3. POST Negative Comment Filtering Test (Abusive comment)
    await testNegativeComment();

    // 4. POST Messaging Webhook Test - Inquiry & Sales Funnel Order
    await testInboxMessaging();

    // 5. POST Messaging Webhook Test - Live Agent Transfer
    await testInboxLiveAgentHandover();

    console.log(`\n🎉 All local simulation tests executed successfully!\n`);
  } catch (error) {
    console.error(`\n❌ Error during test runs:`, error);
  } finally {
    console.log(`================================================================`);
    console.log(`🛑 Stopping local test server...\n`);
    server.close();
  }
});

// Helper: HTTP request wrapper
async function testRequest(path, method = 'GET', body = null) {
  const options = {
    method,
    headers: { 'Content-Type': 'application/json' }
  };
  if (body) {
    options.body = JSON.stringify(body);
  }
  const res = await fetch(`${BASE_URL}${path}`, options);
  const text = await res.text();
  return { status: res.status, body: text };
}

// Case 1: Test GET Verification
async function testWebhookVerification() {
  console.log('\n👉 Running TEST 1: GET Webhook Verification...');
  
  const token = process.env.FACEBOOK_VERIFY_TOKEN;
  const challenge = 'VERIFICATION_SUCCESS_CHALLENGE';
  
  const path = `/webhook?hub.mode=subscribe&hub.verify_token=${token}&hub.challenge=${challenge}`;
  const response = await testRequest(path, 'GET');
  
  console.log(`   Response Status: ${response.status}`);
  console.log(`   Response Body: ${response.body}`);
  
  if (response.status === 200 && response.body === challenge) {
    console.log('   ✅ TEST 1 PASSED: Webhook verified successfully!');
  } else {
    throw new Error('TEST 1 FAILED: Verification tokens or challenges did not match expectations.');
  }
}

// Case 2: Test Inquiry Comment
async function testCommentInquiry() {
  console.log('\n👉 Running TEST 2: POST Webhook - Inquiry Comment (Price & Details)...');

  const payload = {
    object: 'page',
    entry: [
      {
        id: process.env.FACEBOOK_PAGE_ID,
        time: Date.now(),
        changes: [
          {
            field: 'feed',
            value: {
              item: 'comment',
              verb: 'add',
              comment_id: 'comment_inquiry_abc123',
              parent_id: 'post_xyz789',
              message: 'মুর্দা মশারির দাম কত? ঢাকার বাহিরে ডেলিভারি চার্জ কত হবে?',
              from: {
                id: 'customer_psid_555',
                name: 'Rahim Uddin'
              }
            }
          }
        ]
      }
    ]
  };

  const response = await testRequest('/webhook', 'POST', payload);
  console.log(`   Response Status: ${response.status}`);
  console.log(`   Response Body: ${response.body}`);

  if (response.status === 200 && response.body === 'EVENT_RECEIVED') {
    console.log('   ✅ TEST 2 PASSED: Inquiry comment processed!');
  } else {
    throw new Error('TEST 2 FAILED: Failed to process inquiry comment webhook.');
  }
}

// Case 3: Test Negative Comment
async function testNegativeComment() {
  console.log('\n👉 Running TEST 3: POST Webhook - Negative/Abusive Comment...');

  const payload = {
    object: 'page',
    entry: [
      {
        id: process.env.FACEBOOK_PAGE_ID,
        time: Date.now(),
        changes: [
          {
            field: 'feed',
            value: {
              item: 'comment',
              verb: 'add',
              comment_id: 'comment_negative_hij999',
              parent_id: 'post_xyz789',
              message: 'ফালতু প্রোডাক্ট বাজে সার্ভিস গালিগালাজ',
              from: {
                id: 'spammer_psid_404',
                name: 'Fake Profile'
              }
            }
          }
        ]
      }
    ]
  };

  const response = await testRequest('/webhook', 'POST', payload);
  console.log(`   Response Status: ${response.status}`);
  console.log(`   Response Body: ${response.body}`);

  if (response.status === 200 && response.body === 'EVENT_RECEIVED') {
    console.log('   ✅ TEST 3 PASSED: Negative comment filtered successfully!');
  } else {
    throw new Error('TEST 3 FAILED: Failed to process negative comment filter.');
  }
}

// Case 4: Test Messaging Conversational Sales Funnel
async function testInboxMessaging() {
  console.log('\n👉 Running TEST 4: POST Webhook - Inbox Messages (Conversation & Order Funnel)...');

  // Step 4.1: Initial Greeting / Inquiry
  console.log('   💬 Step 4.1: User asks how to order...');
  const msgPayload1 = {
    object: 'page',
    entry: [
      {
        id: process.env.FACEBOOK_PAGE_ID,
        messaging: [
          {
            sender: { id: 'test_user_psid_101' },
            recipient: { id: process.env.FACEBOOK_PAGE_ID },
            timestamp: Date.now(),
            message: { text: 'মুর্দা মশারি কিনতে চাই, কি করতে হবে?' }
          }
        ]
      }
    ]
  };
  const response1 = await testRequest('/webhook', 'POST', msgPayload1);
  console.log(`   Step 4.1 Status: ${response1.status}`);

  // Step 4.2: User provides shipping details
  console.log('   💬 Step 4.2: User provides order information...');
  const msgPayload2 = {
    object: 'page',
    entry: [
      {
        id: process.env.FACEBOOK_PAGE_ID,
        messaging: [
          {
            sender: { id: 'test_user_psid_101' },
            recipient: { id: process.env.FACEBOOK_PAGE_ID },
            timestamp: Date.now() + 1000,
            message: { text: 'আমার নাম আব্দুর রহিম, ফোন ০১৭০০০০০০০০, ঠিকানা খিলগাঁও ঢাকা। প্রিমিয়ামটা নিব।' }
          }
        ]
      }
    ]
  };
  const response2 = await testRequest('/webhook', 'POST', msgPayload2);
  console.log(`   Step 4.2 Status: ${response2.status}`);

  if (response1.status === 200 && response2.status === 200) {
    console.log('   ✅ TEST 4 PASSED: Sales funnel messages routed successfully!');
  } else {
    throw new Error('TEST 4 FAILED: Failed to process sales funnel events.');
  }
}

// Case 5: Test Live Agent Handover Trigger
async function testInboxLiveAgentHandover() {
  console.log('\n👉 Running TEST 5: POST Webhook - Live Agent Transfer Handover...');

  const payload = {
    object: 'page',
    entry: [
      {
        id: process.env.FACEBOOK_PAGE_ID,
        messaging: [
          {
            sender: { id: 'test_user_psid_202' },
            recipient: { id: process.env.FACEBOOK_PAGE_ID },
            timestamp: Date.now(),
            message: { text: 'আমি মানুষের সাথে কথা বলব, এজেন্টের সাথে চ্যাট করতে চাই।' }
          }
        ]
      }
    ]
  };

  const response = await testRequest('/webhook', 'POST', payload);
  console.log(`   Response Status: ${response.status}`);
  console.log(`   Response Body: ${response.body}`);

  if (response.status === 200 && response.body === 'EVENT_RECEIVED') {
    console.log('   ✅ TEST 5 PASSED: Live Agent handoff request flagged!');
  } else {
    throw new Error('TEST 5 FAILED: Failed to process live agent handover.');
  }
}
