// Only AWS's request context can supply the generated development origin.
// Never trust Origin, Host or forwarded headers to configure the application.
export function functionUrlOrigin(domainName: string | undefined, region: string): string {
  const suffix = `.lambda-url.${region}.on.aws`;
  if (!domainName?.endsWith(suffix) || !/^[a-z0-9]+$/.test(domainName.slice(0, -suffix.length)))
    throw new Error('Function URL de desenvolvimento ausente ou inválida no contexto AWS.');
  return `https://${domainName}`;
}
