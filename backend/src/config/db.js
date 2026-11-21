import mongoose from "mongoose";

const connectDB = async () => {
  try {
    // Check whether MongoDB URI exists
    if (!process.env.MONGODB_URI) {
      throw new Error("MONGO_URI is missing in .env file");
    }

    // Connect to MongoDB Atlas
    const connection = await mongoose.connect(process.env.MONGODB_URI);

    console.log(`MongoDB Connected: ${connection.connection.host}`);

  } catch (error) {
    console.error("❌ MongoDB Connection Error!");
    console.error("Error Name:", error.name);
    console.error("Error Message:", error.message);

    process.exit(1);
  }
};

export default connectDB;