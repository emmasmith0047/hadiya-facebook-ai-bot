import dotenv from 'dotenv';

dotenv.config();

const GRAPH_API_VERSION = 'v19.0';
const BASE_URL = `https://graph.facebook.com/${GRAPH_API_VERSION}`;

/**
 * Sends a POST request to Meta Graph API
 */
async function graphPost(endpoint, body = {}) {
  const pageAccessToken = process.env.FACEBOOK_PAGE_ACCESS_TOKEN;
  if (!pageAccessToken) {
    console.error('❌ FACEBOOK_PAGE_ACCESS_TOKEN is not configured.');
    return { success: false, error: 'Token missing' };
  }

  const url = `${BASE_URL}/${endpoint}?access_token=${pageAccessToken}`;
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    const data = await response.json();
    if (!response.ok) {
      console.error(`❌ Graph API Error on ${endpoint}:`, data);
      return { success: false, error: data.error };
    }
    return { success: true, data };
  } catch (err) {
    console.error(`❌ Fetch network error on ${endpoint}:`, err);
    return { success: false, error: err.message };
  }
}

/**
 * Sends a DELETE request to Meta Graph API
 */
async function graphDelete(endpoint) {
  const pageAccessToken = process.env.FACEBOOK_PAGE_ACCESS_TOKEN;
  if (!pageAccessToken) {
    console.error('❌ FACEBOOK_PAGE_ACCESS_TOKEN is not configured.');
    return { success: false, error: 'Token missing' };
  }

  const url = `${BASE_URL}/${endpoint}?access_token=${pageAccessToken}`;
  try {
    const response = await fetch(url, {
      method: 'DELETE',
    });

    const data = await response.json();
    if (!response.ok) {
      console.error(`❌ Graph API Error on DELETE ${endpoint}:`, data);
      return { success: false, error: data.error };
    }
    return { success: true, data };
  } catch (err) {
    console.error(`❌ Fetch network error on DELETE ${endpoint}:`, err);
    return { success: false, error: err.message };
  }
}

/**
 * 1. public comment reply
 * POST /v19.0/{comment_id}/comments
 */
export async function sendPublicCommentReply(commentId, message) {
  console.log(`🤖 Post Public Reply to Comment ID: ${commentId}`);
  return await graphPost(`${commentId}/comments`, { message });
}

/**
 * 2. Send private reply to a comment (initiates DM thread from a comment)
 * POST /v19.0/{comment_id}/private_replies
 */
export async function sendPrivateCommentReply(commentId, message) {
  console.log(`🤖 Send Private Reply (DM) initiated from Comment ID: ${commentId}`);
  return await graphPost(`${commentId}/private_replies`, { message });
}

/**
 * 3. Send direct inbox message to a user (PSID)
 * POST /v19.0/me/messages
 */
export async function sendInboxMessage(psid, messageText) {
  console.log(`🤖 Send direct inbox message to PSID: ${psid}`);
  return await graphPost('me/messages', {
    recipient: { id: psid },
    message: { text: messageText },
  });
}

/**
 * 4. Hide a comment
 * POST /v19.0/{comment_id} with is_hidden=true
 */
export async function hideComment(commentId) {
  console.log(`🤖 Hiding Comment ID: ${commentId}`);
  return await graphPost(commentId, { is_hidden: true });
}

/**
 * 5. Delete a comment
 * DELETE /v19.0/{comment_id}
 */
export async function deleteComment(commentId) {
  console.log(`🤖 Deleting Comment ID: ${commentId}`);
  return await graphDelete(commentId);
}
