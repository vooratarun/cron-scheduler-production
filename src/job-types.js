const config = require("./config");

/*
 * Deliberately allowlist job types and paths. Never accept an arbitrary URL
 * from the management API: that can become an SSRF/internal-network risk.
 *
 * Replace these example paths with the real internal endpoints in your system.
 */
const JOB_TYPES = Object.freeze({
  GENERATE_DAILY_STUDENT_REPORT: {
    baseUrl: config.NANALYTICS_BASE_URL,
    path: "/internal/reports/daily-student-report",
    method: "POST"
  },
  PROCESS_EXAM_ANALYTICS: {
    baseUrl: config.NANALYTICS_BASE_URL,
    path: "/internal/exams/process-analytics",
    method: "POST"
  },
  RECALCULATE_STUDENT_RANKINGS: {
    baseUrl: config.NANALYTICS_BASE_URL,
    path: "/internal/students/recalculate-rankings",
    method: "POST"
  },
  EXPIRE_OLD_EXAM_SESSIONS: {
    baseUrl: config.NEXAM_BASE_URL,
    path: "/internal/exams/expire-sessions",
    method: "POST"
  },
  SEND_FEE_REMINDERS: {
    baseUrl: config.NCOMMERCE_BASE_URL,
    path: "/internal/fees/send-reminders",
    method: "POST"
  }
});

function resolveJobType(jobType) {
  const definition = JOB_TYPES[jobType];
  if (!definition) {
    const error = new Error(`Unsupported jobType: ${jobType}`);
    error.statusCode = 400;
    throw error;
  }
  return definition;
}

module.exports = { JOB_TYPES, resolveJobType };
