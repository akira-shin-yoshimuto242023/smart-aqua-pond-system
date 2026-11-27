// Express 5 forwards rejected async route handlers to the error middleware.
module.exports = (handler) => (req, res, next) =>
  Promise.resolve(handler(req, res, next)).catch(next);
