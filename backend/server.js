import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import dotenv from "dotenv";
import dns from "dns"
import connectDB from "./src/config/db.js"
import authRoutes from "./src/routes/authRoutes.js"
import sessionRoutes from "./src/routes/sessionRoutes.js"
import videoRoutes from "./src/routes/videoRoutes.js"
import  moiveRoutes from "./src/routes/movieRoutes.js"
import aiRoutes from "./src/routes/aiRoutes.js"
import profileRoutes from "./src/routes/profileRoutes.js"
import progressRoutes from "./src/routes/progressRoutes.js"
import seriesRoutes from "./src/routes/seriesRoutes.js"
import billingRoutes from "./src/routes/billingRoutes.js"
import adminRoutes from "./src/routes/adminRoutes.js"

dns.setServers(["8.8.8.8","1.1.1.1"]);

dotenv.config();
const app = express();
const PORT=process.env.PORT||5000
console.log("MONGODB_URI exists:", Boolean(process.env.MONGODB_URI));


// Security middleware
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

app.use(
  '/posters',
  express.static('posters', {
    setHeaders: (res) => {
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    },
  })
);

// Allow frontend communication
app.use(cors({
  origin: process.env.FRONTEND_URL || "http://localhost:3000"
}));

// Parse JSON requests and capture raw body for Razorpay webhook signature verification
app.use(
  express.json({
    verify: (req, res, buf) => {
      req.rawBody = buf.toString();
    },
  })
);

// Log HTTP requests
app.use(morgan("dev"));

// Health-check API
app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "AdiCinemasAPI is running"
  });
});

app.use('/api/auth',authRoutes)
app.use('/api/sessions',sessionRoutes)
app.use('/api/video', videoRoutes)
app.use('/api/movies',moiveRoutes)
app.use('/api/ai', aiRoutes);
app.use('/api/profiles',profileRoutes)
app.use('/api/progress',progressRoutes)
app.use('/api/series',seriesRoutes)
app.use('/api/billing',billingRoutes)
app.use('/api/admin',adminRoutes)

const startServer = async () => {
  await connectDB();

app.listen(PORT,()=>{
  console.log(`server on runnig on port ${PORT}`)
})
};

startServer();
