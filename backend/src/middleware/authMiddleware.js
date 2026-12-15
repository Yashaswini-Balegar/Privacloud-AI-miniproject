import { isConfigured, supabase, localStore } from '../config/supabase.js';
import { verifyAuthToken } from '../utils/authUtils.js';

/**
 * Authentication Middleware
 * Validates cryptographically signed local enclave tokens or Supabase JWTs.
 * Accepts session tokens only through the Authorization header so URLs and logs cannot expose them.
 */
export async function requireAuth(req, res, next) {
  try {
    // Session tokens must not be accepted from URLs, which can be stored in logs and history.
    let token = null;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.split(' ')[1];
    }

    if (!token) {
      return res.status(401).json({
        success: false,
        error: 'Unauthorized. Authentication token is required.'
      });
    }

    // 2. Validate Local Enclave Auth Token (PBKDF2/HMAC-SHA256)
    const localPayload = verifyAuthToken(token);
    if (localPayload) {
      if (!isConfigured) {
        const user = await localStore.getUserById(localPayload.id);
        if (!user || (localPayload.ver ?? 0) !== (user.token_version ?? 0)) {
          return res.status(401).json({
            success: false,
            error: 'Session invalidated or expired. Please sign in again.'
          });
        }
        req.user = {
          id: user.id,
          email: user.email,
          name: user.name || user.email.split('@')[0]
        };
        return next();
      }

      req.user = {
        id: localPayload.id,
        email: localPayload.email,
        name: localPayload.name || localPayload.email?.split('@')[0]
      };
      return next();
    }

    // 3. Validate Supabase Session Token if Supabase is active
    if (isConfigured && supabase) {
      const { data: { user }, error } = await supabase.auth.getUser(token);
      if (!error && user) {
        req.user = {
          id: user.id,
          email: user.email,
          name: user.user_metadata?.name || user.email?.split('@')[0]
        };
        return next();
      }
    }

    return res.status(401).json({
      success: false,
      error: 'Invalid or expired session token. Please log in again.'
    });
  } catch (err) {
    console.error('Auth middleware error:', err);
    return res.status(401).json({
      success: false,
      error: 'Authentication failed.'
    });
  }
}
