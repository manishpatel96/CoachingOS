const { z } = require('zod');

/**
 * Coerces empty strings, null, undefined, or 0 into null for optional foreign keys.
 */
const optionalId = () =>
  z.preprocess((val) => {
    if (val === '' || val === null || val === undefined || val === 0 || val === '0') {
      return null;
    }
    const n = Number(val);
    return Number.isNaN(n) ? val : n;
  }, z.number().int().positive().nullable().optional());

module.exports = { optionalId };
