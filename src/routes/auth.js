import express from "express";
import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";
import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
import { UserModel } from "../models/Users.js";

const JWT_SECRET_KEY = process.env.JWT_SECRET_KEY;

const router = express.Router();

// bcrypt throws on a missing password, and an object as username would be
// read as a MongoDB query
const requireCredentials = (req, res, next) => {
  const { username, password } = req.body;
  const isText = (value) => typeof value === "string" && value !== "";
  if (!isText(username) || !isText(password)) {
    return res
      .status(400)
      .json({ isSuccess: false, message: "Username and password are required!" });
  }
  next();
};

// Express 4 does not catch errors in async routes, they would stop the server
const sendError = (res, error) => {
  console.error(error);
  res.status(500).json({
    isSuccess: false,
    message: "Something went wrong. Please try again.",
  });
};

/*-------------------------Register User----------------------------------*/
router.post("/register", requireCredentials, async (req, res) => {
  try {
    const { username, password } = req.body;
    const user = await UserModel.findOne({ username });

    if (user) {
      return res.json({ isSuccess: false, message: "User already exist!" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const currentDate = new Date();
    const formattedDate = `${
      currentDate.getMonth() + 1
    }-${currentDate.getDate()}-${currentDate.getFullYear()}`;

    const newUser = new UserModel({
      username,
      password: hashedPassword,
      joinDate: formattedDate,
    });
    await newUser.save();

    res.json({ isSuccess: true, message: "User registered successfully" });
  } catch (error) {
    sendError(res, error);
  }
});

/*-------------------------Login User----------------------------------*/
router.post("/login", requireCredentials, async (req, res) => {
  try {
    const { username, password } = req.body;
    const user = await UserModel.findOne({ username });

    if (!user)
      return res.json({ isSuccess: false, message: "User doesn't exist!" });

    const isPasswordValid = await bcrypt.compare(password, user.password);

    if (!isPasswordValid) {
      return res.json({ isSuccess: false, message: "Password is incorrect!" });
    }

    const token = jwt.sign({ id: user._id }, JWT_SECRET_KEY);
    res.json({
      isSuccess: true,
      token,
      userID: user._id,
      username: user.username,
      watchList: user.watchList,
      message: "Login Successfull!",
    });
  } catch (error) {
    sendError(res, error);
  }
});

export { router as authRouter };
