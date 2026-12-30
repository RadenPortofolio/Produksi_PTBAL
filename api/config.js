// Vercel Serverless Function — simpan di path: api/config.js
export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.status(200).json({
    url: process.env.SUPABASE_URL || 'https://sgedylzkxmsiptswzcir.supabase.co',
    anonKey: process.env.SUPABASE_ANON_KEY || 'sb_publishable_PyHGcGRtZ8QlPkRjDrv_Ug_cqihBV8q'
  });
}
