export const BAN_BUCKET = 'ban-evidence';
export const BAN_MAX_IMAGES = 5;
export const BAN_MAX_IMAGE_BYTES = 20 * 1024 * 1024;
export const BAN_MAX_TOTAL_BYTES = 60 * 1024 * 1024;
export const BAN_IMAGE_TYPES = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp' };
export const BAN_REASON_MIN = 8;
export const BAN_REASON_MAX = 1000;

export function parseDiscordId(input) {
  const s = String(input ?? '').trim();
  const m = s.match(/^<@!?(\d{5,25})>$/) || s.match(/^(\d{5,25})$/);
  return m ? m[1] : null;
}

export const BAN_IMAGE_PATH = /^bans\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|gif|webp)$/;
