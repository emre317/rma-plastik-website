import rateLimit from 'express-rate-limit';

function limitMessage(message) {
  return {
    success: false,
    message,
  };
}

export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: limitMessage(
    'Too many login attempts. Please try again later.'
  ),
});

// The WhatsApp download link (public): generous for a customer, a wall for guessing
export const offerFilesLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 120,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: limitMessage('Too many requests. Please try again later.'),
});

export const quoteSubmitLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: limitMessage(
    'Too many requests. Please try again later or contact us by email.'
  ),
});

export const leadSubmitLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: limitMessage(
    'Too many requests. Please try again later.'
  ),
});

export const passwordResetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: limitMessage(
    'Çok fazla deneme yapıldı. Lütfen 15 dakika sonra tekrar deneyin.'
  ),
});

export const meetingSubmitLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: limitMessage(
    'Too many requests. Please try again later or contact us by email.'
  ),
});

export const supportSubmitLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: limitMessage(
    'Too many requests. Please try again later or contact us by email.'
  ),
});

// Reference + e-mail lookup (public): generous for a customer, a wall for guessing the reference
export const supportLookupLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: limitMessage('Too many requests. Please try again later.'),
});

// Website calendar: read only, but not unlimited
export const availabilityLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: limitMessage('Too many requests. Please try again in a minute.'),
});
