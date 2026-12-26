const SENSITIVE_ENVIRONMENT_VARIABLE = /(?:API_KEY|KEY(?:_ID)?|TOKEN|SECRET|PASSWORD|CREDENTIALS?|PRIVATE_KEY|CONNECTION_STRING|PGPASSWORD|(?:DATABASE|POSTGRES)(?:_[A-Z0-9]+)*_URL(?:_[A-Z0-9]+)*)(?:_|$)/i;

function createUntrustedChildEnvironment(source = process.env) {
  return Object.fromEntries(
    Object.entries(source).filter(([name, value]) =>
      !SENSITIVE_ENVIRONMENT_VARIABLE.test(name) && typeof value === "string"
    )
  );
}

module.exports = { createUntrustedChildEnvironment };
