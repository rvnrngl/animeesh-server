import jwt from "jsonwebtoken";

// Only lets requests with a valid login token through. Routes must use
// req.userID, never an ID sent by the client.
export const requireUser = (req, res, next) => {
  const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
  try {
    const { id } = jwt.verify(token, process.env.JWT_SECRET_KEY, {
      algorithms: ["HS256"],
    });
    req.userID = id;
  } catch {
    return res.status(401).json({ message: "Please log in again." });
  }
  next();
};

// for routes with the user's ID in the URL
export const requireOwnID = (req, res, next, userID) => {
  if (userID !== req.userID) {
    return res.status(403).json({ message: "This is not your account." });
  }
  next();
};
