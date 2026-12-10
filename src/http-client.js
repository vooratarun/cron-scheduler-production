const axios = require("axios");
const config = require("./config");
const logger = require("./logger");

const client = axios.create({
  timeout: config.HTTP_TIMEOUT_MS,
  validateStatus: (status) => status >= 200 && status < 300
});

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function invokeService(definition, payload, context) {
  const url = new URL(definition.path, definition.baseUrl).toString();
  let lastError;

  for (let attempt = 0; attempt <= config.HTTP_MAX_RETRIES; attempt += 1) {
    try {
      const response = await client.request({
        method: definition.method,
        url,
        data: payload,
        headers: {
          "content-type": "application/json",
          "x-correlation-id": context.executionId,
          "x-scheduler-job-id": context.jobId
        }
      });
      return { httpStatus: response.status };
    } catch (err) {
      lastError = err;
      const status = err.response?.status;
      const retryable = !status || status === 408 || status === 429 || status >= 500;

      if (!retryable || attempt === config.HTTP_MAX_RETRIES) break;

      const delay = config.RETRY_BASE_DELAY_MS * (2 ** attempt);
      logger.warn({ jobId: context.jobId, attempt: attempt + 1, delay, status }, "Retrying downstream request");
      await sleep(delay);
    }
  }

  throw lastError;
}

module.exports = { invokeService };
