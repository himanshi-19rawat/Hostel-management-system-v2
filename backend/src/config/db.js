const mysql = require('mysql2/promise');
require('dotenv').config();

const connectionUri = process.env.DATABASE_URL || process.env.MYSQL_URL;
const sslConfig = process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : undefined;

const pool = connectionUri
  ? mysql.createPool({
      uri: connectionUri,
      waitForConnections: true,
      connectionLimit: 15,
      queueLimit: 0,
      dateStrings: true,
      ...(sslConfig ? { ssl: sslConfig } : {})
    })
  : mysql.createPool({
      host: process.env.DB_HOST || 'localhost',
      port: Number(process.env.DB_PORT) || 3306,
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || '',
      database: process.env.DB_NAME || 'hostel_tqm_db',
      waitForConnections: true,
      connectionLimit: 15,
      queueLimit: 0,
      dateStrings: true,
      ...(sslConfig ? { ssl: sslConfig } : {})
    });

module.exports = pool;
