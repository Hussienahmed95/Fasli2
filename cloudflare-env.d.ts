declare namespace Cloudflare {
  interface Env {
    ADMIN_SECRET?: string;
    OWNER_SECRET?: string;
    DB?: D1Database;
    BUCKET?: R2Bucket;
  }
}
