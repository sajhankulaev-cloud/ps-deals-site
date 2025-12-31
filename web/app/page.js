import pg from "pg";

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });

export default async function Page() {
  const q = await pool.query(`
    SELECT
      g.title, g.cover_url, g.platforms, g.ps_store_url, g.edition, g.subscription, g.ru_text, g.ru_voice,
      o_tr.price_current as tr_price, o_tr.price_old as tr_old, o_tr.currency as tr_cur, o_tr.discount_percent as tr_disc, o_tr.discount_end as tr_end,
      o_ua.price_current as ua_price, o_ua.price_old as ua_old, o_ua.currency as ua_cur, o_ua.discount_percent as ua_disc, o_ua.discount_end as ua_end
    FROM games g
    LEFT JOIN offers o_tr ON o_tr.game_id = g.id AND o_tr.region='TR'
    LEFT JOIN offers o_ua ON o_ua.game_id = g.id AND o_ua.region='UA'
    ORDER BY COALESCE(o_tr.discount_end, o_ua.discount_end) NULLS LAST,
             COALESCE(o_tr.discount_percent, o_ua.discount_percent,0) DESC,
             g.title ASC
    LIMIT 200;
  `);

  const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("ru-RU") : "—");

  return (
    <main style={{ padding: 24, fontFamily: "system-ui" }}>
      <h1>PS Deals (локально)</h1>
      <p>
        Импорт: <code>POST http://localhost:8787/import</code>
      </p>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 16 }}>
        {q.rows.map((r) => (
          <a key={r.ps_store_url} href={r.ps_store_url} target="_blank"
             style={{ border: "1px solid #ddd", borderRadius: 12, padding: 12, textDecoration: "none", color: "inherit" }}>
            {r.cover_url ? (
              <img src={r.cover_url} alt={r.title} style={{ width: "100%", height: 150, objectFit: "cover", borderRadius: 10 }} />
            ) : (
              <div style={{ width: "100%", height: 150, background: "#f3f3f3", borderRadius: 10 }} />
            )}

            <div style={{ marginTop: 10, fontWeight: 700, lineHeight: 1.2 }}>{r.title}</div>
            <div style={{ fontSize: 12, opacity: 0.8 }}>
              {(r.platforms || []).join(", ")}{r.edition ? ` · ${r.edition}` : ""}
            </div>

            <div style={{ marginTop: 6, fontSize: 12, opacity: 0.9 }}>
              Подписка: {r.subscription || "unknown"}<br/>
              RU: текст {r.ru_text ? "✅" : "—"} · озвучка {r.ru_voice ? "✅" : "—"}
            </div>

            <div style={{ marginTop: 10, fontSize: 13 }}>
              <b>TR</b>: {r.tr_price ?? "—"} {r.tr_cur ?? ""}{r.tr_old ? ` (было ${r.tr_old})` : ""} {r.tr_disc ? `(-${r.tr_disc}%)` : ""}<br/>
              до: {fmtDate(r.tr_end)}<br/>
              <b>UA</b>: {r.ua_price ?? "—"} {r.ua_cur ?? ""}{r.ua_old ? ` (было ${r.ua_old})` : ""} {r.ua_disc ? `(-${r.ua_disc}%)` : ""}<br/>
              до: {fmtDate(r.ua_end)}
            </div>
          </a>
        ))}
      </div>
    </main>
  );
}
