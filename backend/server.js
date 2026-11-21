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
import  moiveRoutes from "./src/routes/moiveRoutes.js"


dns.setServers(["8.8.8.8","1.1.1.1"]);

dotenv.config();
const app = express();
const PORT=process.env.PORT||5000
console.log("MONGODB_URI exists:", Boolean(process.env.MONGODB_URI));


// Security middleware
app.use(helmet());

// Allow frontend communication
app.use(cors({
  origin: process.env.FRONTEND_URL || "http://localhost:3000"
}));

// Parse JSON requests
app.use(express.json());

// Log HTTP requests
app.use(morgan("dev"));

// Health-check API
app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Netflix API is running"
  });
});

app.use('/api/auth',authRoutes)
app.use('/api/sessions',sessionRoutes)
app.use('/api/video', videoRoutes)
app.use('/api/movies',moiveRoutes)

const startServer = async () => {
  await connectDB();

app.listen(PORT,()=>{
  console.log(`server on runnig on port ${PORT}`)
})
};

startServer();
