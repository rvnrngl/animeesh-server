// Run with: node --test src
// The database is replaced by a fake one, nothing connects to MongoDB.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import express from "express";
import jwt from "jsonwebtoken";

process.env.JWT_SECRET_KEY = "test-secret";
const { UserModel } = await import("../models/Users.js");
const { userRouter } = await import("../routes/user.js");
const { watchListRouter } = await import("../routes/watch-list.js");

let users;
const reset = () => {
  users = {};
  for (const id of ["alice", "bob"]) {
    users[id] = { username: id, joinDate: "1-1-2024", watchList: [], save() {} };
  }
};
UserModel.findById = async (id) => users[id];
UserModel.findByIdAndDelete = async (id) => delete users[id];

const app = express();
app.use(express.json());
app.use("/user", userRouter);
app.use("/watch-list", watchListRouter);
const server = app.listen(0);
after(() => server.close());

const call = async (method, path, { token, body } = {}) => {
  const res = await fetch(`http://localhost:${server.address().port}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, data: await res.json() };
};
const alice = jwt.sign({ id: "alice" }, "test-secret");

const ROUTES = [
  ["GET", "/user/alice"],
  ["PUT", "/user/update/username"],
  ["PUT", "/user/update/password"],
  ["DELETE", "/user/alice"],
  ["GET", "/watch-list/alice"],
  ["GET", "/watch-list/infos/alice"],
  ["PUT", "/watch-list/add"],
  ["PUT", "/watch-list/update"],
  ["PUT", "/watch-list/remove"],
];

test("every route needs a valid token", async () => {
  reset();
  const forged = jwt.sign({ id: "alice" }, "wrong-secret");
  const unsigned = jwt.sign({ id: "alice" }, null, { algorithm: "none" });
  const body = { userID: "alice", newUsername: "hacked", animeID: "1" };

  for (const [method, path] of ROUTES) {
    for (const token of [undefined, "nonsense", forged, unsigned]) {
      const sent = method === "PUT" ? body : undefined;
      const { status } = await call(method, path, { token, body: sent });
      assert.equal(status, 401, `${method} ${path}`);
    }
  }
  assert.equal(users.alice.username, "alice");
});

test("a user can't reach another account through the URL", async () => {
  reset();
  for (const [method, path] of ROUTES.filter(([, path]) => path.endsWith("alice"))) {
    const target = path.replace("alice", "bob");
    assert.equal((await call(method, target, { token: alice })).status, 403, target);
  }
  assert.ok(users.bob);
});

test("a userID in the body is ignored, the token decides", async () => {
  reset();
  const send = (path, body) =>
    call("PUT", path, { token: alice, body: { userID: "bob", ...body } });

  await send("/user/update/username", { newUsername: "renamed" });
  await send("/watch-list/add", { animeID: "1", title: "A" });

  assert.equal(users.bob.username, "bob");
  assert.equal(users.bob.watchList.length, 0);
  assert.equal(users.alice.username, "renamed");
  assert.equal(users.alice.watchList.length, 1);
});

test("your own account still works", async () => {
  reset();
  const { data } = await call("GET", "/user/alice", { token: alice });
  assert.equal(data.username, "alice");
  await call("DELETE", "/user/alice", { token: alice });
  assert.deepEqual(Object.keys(users), ["bob"]);
});
