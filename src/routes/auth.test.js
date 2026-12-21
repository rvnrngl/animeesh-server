// Run with: node --test src
// The database is replaced by a fake one, nothing connects to MongoDB.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import bcrypt from "bcrypt";
import express from "express";

process.env.JWT_SECRET_KEY = "test-secret";
const { UserModel } = await import("../models/Users.js");
const { authRouter } = await import("./auth.js");

const alice = {
  _id: "alice",
  username: "alice",
  password: await bcrypt.hash("secret", 4),
};
const findAlice = async ({ username }) =>
  username === "alice" ? alice : null;
const saved = [];
UserModel.findOne = findAlice;
UserModel.prototype.save = async function () {
  saved.push(this.username);
};

const app = express();
app.use(express.json());
app.use("/auth", authRouter);
const server = app.listen(0);
after(() => server.close());

const post = async (path, body) => {
  const res = await fetch(`http://localhost:${server.address().port}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(2000),
  });
  return { status: res.status, data: await res.json() };
};

test("incomplete or non-text input is refused", async () => {
  for (const path of ["/auth/login", "/auth/register"]) {
    for (const body of [
      {},
      { username: "alice" },
      { username: "new" },
      { username: "alice", password: 1 },
      { username: "", password: "secret" },
      { username: { $ne: null }, password: "secret" },
    ]) {
      const { status, data } = await post(path, body);
      assert.equal(status, 400, `${path} ${JSON.stringify(body)}`);
      assert.equal(data.isSuccess, false);
    }
  }
  assert.deepEqual(saved, []);
});

test("a database error is answered and the server keeps running", async () => {
  UserModel.findOne = async () => {
    throw new Error("database is down");
  };
  const body = { username: "alice", password: "secret" };
  assert.equal((await post("/auth/login", body)).status, 500);
  assert.equal((await post("/auth/register", body)).status, 500);
  UserModel.findOne = findAlice;
});

test("login and register still work", async () => {
  const login = (password) =>
    post("/auth/login", { username: "alice", password });
  assert.ok((await login("secret")).data.token);
  assert.equal((await login("wrong")).data.message, "Password is incorrect!");

  const { data } = await post("/auth/register", {
    username: "new",
    password: "secret",
  });
  assert.equal(data.isSuccess, true);
  assert.deepEqual(saved, ["new"]);
});
