declare namespace Cloudflare {
  interface Env {
    ADMIN_SECRET?: string;
    OWNER_SECRET?: string;
    DB?: D1Database;
    BUCKET?: R2Bucket;
  }
}

declare module "*.sql?raw" {
  const sql: string;
  export default sql;
}
