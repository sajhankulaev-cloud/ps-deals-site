import pg from "pg";
export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });

export async function upsertGameAndOffers(payload) {
  const {
    ps_store_url,
    title,
    edition,
    cover_url,
    platforms,
    ru_text,
    ru_voice,
    subscription,
    offers
  } = payload;

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const g = await client.query(
      `
      INSERT INTO games (ps_store_url, title, edition, cover_url, platforms, ru_text, ru_voice, subscription, updated_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8, now())
      ON CONFLICT (ps_store_url) DO UPDATE SET
        title=EXCLUDED.title,
        edition=EXCLUDED.edition,
        cover_url=EXCLUDED.cover_url,
        platforms=EXCLUDED.platforms,
        ru_text=EXCLUDED.ru_text,
        ru_voice=EXCLUDED.ru_voice,
        subscription=EXCLUDED.subscription,
        updated_at=now()
      RETURNING id;
      `,
      [ps_store_url, title, edition, cover_url, platforms, ru_text, ru_voice, subscription]
    );

    const gameId = g.rows[0].id;

    for (const o of offers) {
      await client.query(
        `
        INSERT INTO offers (game_id, region, price_current, price_old, currency, discount_percent, discount_end, updated_at)
        VALUES ($1,$2,$3,$4,$5,$6,$7, now())
        ON CONFLICT (game_id, region) DO UPDATE SET
          price_current=EXCLUDED.price_current,
          price_old=EXCLUDED.price_old,
          currency=EXCLUDED.currency,
          discount_percent=EXCLUDED.discount_percent,
          discount_end=EXCLUDED.discount_end,
          updated_at=now();
        `,
        [gameId, o.region, o.price_current, o.price_old, o.currency, o.discount_percent, o.discount_end]
      );
    }

    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
}
