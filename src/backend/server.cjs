// ============================================================
//  FinPort — Node.js API Server
//  Connects React frontend to MySQL finport database
//
//  SETUP (run these once in terminal):
//    npm init -y
//    npm install express mysql2 cors dotenv
//
//  CREATE a .env file in the same folder:
//    DB_HOST=localhost
//    DB_USER=root
//    DB_PASSWORD=your_password_here
//    DB_NAME=finport
//    PORT=5000
//
//  START SERVER:
//    node server.js
// ============================================================

require("dotenv").config();
const express = require("express");
const mysql   = require("mysql2/promise");
const cors    = require("cors");

const app    = express();
const PORT   = process.env.PORT || 5000;
const AI_URL = "http://localhost:8000";

app.use(cors());
app.use(express.json());

// ─── DATABASE CONNECTION POOL ─────────────────────────────────────────────────
const pool = mysql.createPool({
  host:     process.env.DB_HOST     || "localhost",
  user:     process.env.DB_USER     || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME     || "finport",
  waitForConnections: true,
  connectionLimit:    10,
});

// Test DB connection on startup
pool.getConnection()
  .then(conn => {
    console.log("✅ MySQL connected successfully");
    conn.release();
  })
  .catch(err => {
    console.error("❌ MySQL connection failed:", err.message);
  });

// ─── HEALTH CHECK ─────────────────────────────────────────────────────────────
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", time: new Date().toISOString() });
});

// ─── DASHBOARD KPIs ───────────────────────────────────────────────────────────
app.get("/api/dashboard/kpis", async (req, res) => {
  try {
    const [aumRows] = await pool.query(`
      SELECT
        ROUND(SUM(market_value), 2)     AS totalAUM,
        ROUND(SUM(unrealized_pnl), 2)   AS totalPnl,
        ROUND(AVG(pnl_pct), 2)          AS avgReturn
      FROM vw_portfolio_value
    `);

    const [alertRows] = await pool.query(`
      SELECT
        COUNT(*)                                         AS activeAlerts,
        SUM(severity = 'Critical' AND is_resolved = 0)  AS criticalAlerts
      FROM Alert
      WHERE is_resolved = 0
    `);

    res.json({
      totalAUM:       aumRows[0].totalAUM        || 0,
      totalPnl:       aumRows[0].totalPnl        || 0,
      avgReturn:      aumRows[0].avgReturn        || 0,
      activeAlerts:   alertRows[0].activeAlerts   || 0,
      criticalAlerts: alertRows[0].criticalAlerts || 0,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── AUM TREND (monthly) ──────────────────────────────────────────────────────
app.get("/api/dashboard/aum-trend", async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT
        DATE_FORMAT(trade_date, '%b %Y')  AS month,
        DATE_FORMAT(trade_date, '%Y-%m')  AS sort_key,
        ROUND(SUM(total_amount), 2)       AS aum
      FROM \`Transaction\`
      WHERE transaction_type IN ('Buy', 'Deposit')
      GROUP BY DATE_FORMAT(trade_date, '%Y-%m'), DATE_FORMAT(trade_date, '%b %Y')
      ORDER BY sort_key DESC
      LIMIT 6
    `);
    res.json(rows.reverse());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── ASSET CLASS ALLOCATION ───────────────────────────────────────────────────
app.get("/api/dashboard/allocation", async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT
        asset_class                              AS name,
        ROUND(SUM(class_value), 2)               AS value,
        ROUND(SUM(class_value) * 100.0 /
          (SELECT SUM(class_value) FROM vw_asset_allocation), 2) AS pct
      FROM vw_asset_allocation
      GROUP BY asset_class
      ORDER BY value DESC
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── ADVISOR AUM LEADERBOARD ──────────────────────────────────────────────────
app.get("/api/dashboard/advisors", async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT
        CONCAT(adv.first_name, ' ', adv.last_name)  AS name,
        adv.specialty,
        COUNT(DISTINCT c.client_id)                  AS num_clients,
        ROUND(SUM(v.market_value) / 1000, 1)         AS aum
      FROM Advisor adv
      JOIN Client_Advisor ca ON adv.advisor_id = ca.advisor_id
        AND ca.end_date IS NULL AND ca.is_primary = 1
      JOIN Client c     ON ca.client_id  = c.client_id
      JOIN Account a    ON c.client_id   = a.client_id
      JOIN Portfolio p  ON a.account_id  = p.account_id
      JOIN vw_portfolio_value v ON v.portfolio_id = p.portfolio_id
      GROUP BY adv.advisor_id, adv.first_name, adv.last_name, adv.specialty
      ORDER BY aum DESC
      LIMIT 8
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── CLIENTS LIST ─────────────────────────────────────────────────────────────
app.get("/api/clients", async (req, res) => {
  try {
    const { search, risk } = req.query;

    let query = `
      SELECT
        c.client_id                                      AS id,
        CONCAT(c.first_name, ' ', c.last_name)          AS name,
        c.risk_profile                                   AS risk,
        c.kyc_verified                                   AS kyc,
        COUNT(DISTINCT a.account_id)                     AS accounts,
        ROUND(SUM(v.market_value), 2)                    AS aum,
        ROUND(SUM(v.unrealized_pnl), 2)                  AS pnl,
        CONCAT(adv.first_name, ' ', adv.last_name)       AS advisor
      FROM Client c
      JOIN Account a        ON c.client_id    = a.client_id
      JOIN Portfolio p      ON a.account_id   = p.account_id
      JOIN vw_portfolio_value v ON v.portfolio_id = p.portfolio_id
      JOIN Client_Advisor ca ON c.client_id   = ca.client_id
        AND ca.is_primary = 1 AND ca.end_date IS NULL
      JOIN Advisor adv      ON ca.advisor_id  = adv.advisor_id
      WHERE 1=1
    `;

    const params = [];

    if (risk && risk !== "All") {
      query += ` AND c.risk_profile = ?`;
      params.push(risk);
    }

    if (search) {
      query += ` AND (
        CONCAT(c.first_name,' ',c.last_name) LIKE ? OR
        CONCAT(adv.first_name,' ',adv.last_name) LIKE ?
      )`;
      params.push(`%${search}%`, `%${search}%`);
    }

    query += ` GROUP BY c.client_id, c.first_name, c.last_name,
                        c.risk_profile, c.kyc_verified,
                        adv.first_name, adv.last_name
               ORDER BY aum DESC`;

    const [rows] = await pool.query(query, params);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── SINGLE CLIENT DETAIL ─────────────────────────────────────────────────────
app.get("/api/clients/:id", async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT
        c.client_id                                 AS id,
        CONCAT(c.first_name, ' ', c.last_name)     AS name,
        c.email,
        c.phone,
        c.risk_profile                              AS risk,
        c.kyc_verified                              AS kyc,
        co.country_name                             AS country,
        CONCAT(adv.first_name,' ',adv.last_name)   AS advisor,
        adv.specialty,
        ROUND(SUM(v.market_value), 2)               AS aum,
        ROUND(SUM(v.unrealized_pnl), 2)             AS pnl,
        COUNT(DISTINCT a.account_id)                AS accounts
      FROM Client c
      JOIN Country co       ON c.country_id    = co.country_id
      JOIN Account a        ON c.client_id     = a.client_id
      JOIN Portfolio p      ON a.account_id    = p.account_id
      JOIN vw_portfolio_value v ON v.portfolio_id = p.portfolio_id
      JOIN Client_Advisor ca ON c.client_id    = ca.client_id
        AND ca.is_primary = 1 AND ca.end_date IS NULL
      JOIN Advisor adv      ON ca.advisor_id   = adv.advisor_id
      WHERE c.client_id = ?
      GROUP BY c.client_id, c.first_name, c.last_name,
               c.email, c.phone, c.risk_profile, c.kyc_verified,
               co.country_name, adv.first_name, adv.last_name, adv.specialty
    `, [req.params.id]);

    if (rows.length === 0) return res.status(404).json({ error: "Client not found" });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── CLIENT HOLDINGS ──────────────────────────────────────────────────────────
app.get("/api/clients/:id/holdings", async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT
        s.ticker,
        s.security_name   AS name,
        ac.class_name     AS cls,
        h.quantity        AS qty,
        h.avg_cost_basis  AS cost,
        ph.close_price    AS price,
        p.portfolio_name  AS portfolio,
        ROUND(h.quantity * ph.close_price, 2)                                      AS market_value,
        ROUND((ph.close_price - h.avg_cost_basis) * h.quantity, 2)                 AS pnl,
        ROUND(((ph.close_price - h.avg_cost_basis) / h.avg_cost_basis) * 100, 2)   AS pnl_pct
      FROM Holding h
      JOIN Portfolio p      ON h.portfolio_id  = p.portfolio_id
      JOIN Account a        ON p.account_id    = a.account_id
      JOIN Security s       ON h.security_id   = s.security_id
      JOIN Asset_Class ac   ON s.asset_class_id= ac.asset_class_id
      JOIN Price_History ph ON ph.security_id  = h.security_id
      JOIN (
        SELECT security_id, MAX(price_date) AS latest_date
        FROM Price_History GROUP BY security_id
      ) latest ON ph.security_id = latest.security_id
             AND ph.price_date   = latest.latest_date
      WHERE a.client_id = ?
      ORDER BY market_value DESC
    `, [req.params.id]);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── ALL HOLDINGS ─────────────────────────────────────────────────────────────
app.get("/api/holdings", async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT
        s.ticker,
        s.security_name                                                              AS name,
        ac.class_name                                                                AS cls,
        h.quantity                                                                   AS qty,
        h.avg_cost_basis                                                             AS cost,
        ph.close_price                                                               AS price,
        p.portfolio_name                                                             AS portfolio,
        ROUND(h.quantity * ph.close_price, 2)                                        AS market_value,
        ROUND((ph.close_price - h.avg_cost_basis) * h.quantity, 2)                   AS pnl,
        ROUND(((ph.close_price - h.avg_cost_basis) / h.avg_cost_basis) * 100, 2)     AS pnl_pct
      FROM Holding h
      JOIN Portfolio p      ON h.portfolio_id  = p.portfolio_id
      JOIN Security s       ON h.security_id   = s.security_id
      JOIN Asset_Class ac   ON s.asset_class_id= ac.asset_class_id
      JOIN Price_History ph ON ph.security_id  = h.security_id
      JOIN (
        SELECT security_id, MAX(price_date) AS latest_date
        FROM Price_History GROUP BY security_id
      ) latest ON ph.security_id = latest.security_id
             AND ph.price_date   = latest.latest_date
      ORDER BY market_value DESC
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── TRANSACTIONS ─────────────────────────────────────────────────────────────
app.get("/api/transactions", async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT
        t.transaction_id                                AS id,
        DATE_FORMAT(t.trade_date, '%Y-%m-%d')           AS date,
        CONCAT(c.first_name, ' ', c.last_name)          AS client,
        COALESCE(s.ticker, '-')                         AS ticker,
        t.transaction_type                              AS type,
        t.quantity                                      AS qty,
        t.price_per_unit                                AS price,
        t.total_amount                                  AS total,
        t.fees
      FROM \`Transaction\` t
      JOIN Account a ON t.account_id = a.account_id
      JOIN Client  c ON a.client_id  = c.client_id
      LEFT JOIN Security s ON t.security_id = s.security_id
      ORDER BY t.trade_date DESC
      LIMIT 50
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── ALERTS ───────────────────────────────────────────────────────────────────
app.get("/api/alerts", async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT
        al.alert_id                                     AS id,
        al.alert_type                                   AS type,
        al.severity,
        al.message                                      AS msg,
        al.is_resolved                                  AS resolved,
        DATE_FORMAT(al.triggered_at, '%b %d')           AS time,
        CONCAT(c.first_name, ' ', c.last_name)          AS client
      FROM Alert al
      JOIN Account a ON al.account_id = a.account_id
      JOIN Client  c ON a.client_id   = c.client_id
      ORDER BY al.triggered_at DESC
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── RESOLVE ALERT ────────────────────────────────────────────────────────────
app.patch("/api/alerts/:id/resolve", async (req, res) => {
  try {
    await pool.query(`
      UPDATE Alert
      SET is_resolved = 1, resolved_at = NOW()
      WHERE alert_id = ?
    `, [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── AI LAYER PROXY ───────────────────────────────────────────────────────────
app.get("/api/ai/health", async (req, res) => {
  try {
    const response = await fetch(`${AI_URL}/health`);
    const data = await response.json();
    res.json(data);
  } catch (err) {
    res.status(503).json({ error: "AI server not running", detail: err.message });
  }
});

app.post("/api/ai/anomalies", async (req, res) => {
  try {
    const response = await fetch(`${AI_URL}/ai/anomalies`, { method: "POST" });
    const data = await response.json();
    res.json(data);
  } catch (err) {
    res.status(503).json({ error: "AI server not running", detail: err.message });
  }
});

app.post("/api/ai/rebalance", async (req, res) => {
  try {
    const response = await fetch(`${AI_URL}/ai/rebalance`, { method: "POST" });
    const data = await response.json();
    res.json(data);
  } catch (err) {
    res.status(503).json({ error: "AI server not running", detail: err.message });
  }
});

app.post("/api/ai/forecast", async (req, res) => {
  try {
    const response = await fetch(`${AI_URL}/ai/forecast`, { method: "POST" });
    const data = await response.json();
    res.json(data);
  } catch (err) {
    res.status(503).json({ error: "AI server not running", detail: err.message });
  }
});

app.post("/api/ai/sentiment", async (req, res) => {
  try {
    const response = await fetch(`${AI_URL}/ai/sentiment`, { method: "POST" });
    const data = await response.json();
    res.json(data);
  } catch (err) {
    res.status(503).json({ error: "AI server not running", detail: err.message });
  }
});

// ─── START SERVER ─────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`🚀 FinPort API running at http://localhost:${PORT}`);
  console.log(`   Health check: http://localhost:${PORT}/api/health`);
  console.log(`   AI layer:     ${AI_URL}`);
});
