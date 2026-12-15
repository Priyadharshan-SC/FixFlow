import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';

const app = express();
const PORT = process.env.PORT || 5000;

// Baseline middleware (Phase 1: boot only — no auth, no database, no business APIs)
app.use(helmet());
app.use(cors());
app.use(express.json());
if (process.env.NODE_ENV !== 'production') {
  app.use(morgan('dev'));
}

// Startup verification route only. Real API routes arrive in Phase 2.
app.get('/', (req, res) => {
  res.json({
    name: 'FixFlow API',
    phase: 1,
    status: 'running',
  });
});

app.listen(PORT, () => {
  console.log(`FixFlow backend (Phase 1) listening on port ${PORT}`);
});
