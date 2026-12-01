require("dotenv").config();

const readline = require("node:readline");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const User = require("../server/models/User");

function ask(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => rl.question(question, (answer) => {
    rl.close();
    resolve(answer.trim());
  }));
}

function askHidden(question) {
  if (!process.stdin.isTTY || typeof process.stdin.setRawMode !== "function") {
    return Promise.reject(new Error("Run this command directly in an interactive Terminal window."));
  }

  return new Promise((resolve, reject) => {
    const stdin = process.stdin;
    const stdout = process.stdout;
    let value = "";

    stdout.write(question);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");

    function cleanup() {
      stdin.removeListener("data", onData);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write("\n");
    }

    function onData(chunk) {
      for (const character of chunk) {
        if (character === "\u0003") {
          cleanup();
          reject(new Error("Password reset cancelled."));
          return;
        }
        if (character === "\r" || character === "\n") {
          cleanup();
          resolve(value);
          return;
        }
        if (character === "\u007f" || character === "\b") {
          if (value.length > 0) {
            value = value.slice(0, -1);
            stdout.write("\b \b");
          }
          continue;
        }
        if (character >= " " && character !== "\u007f") {
          value += character;
          stdout.write("*");
        }
      }
    }

    stdin.on("data", onData);
  });
}

async function main() {
  const environment = process.env.NODE_ENV || "development";
  if (environment === "production") {
    throw new Error("Local password recovery is disabled in production.");
  }
  if (process.env.ALLOW_LOCAL_PASSWORD_RESET !== "true") {
    throw new Error("Set ALLOW_LOCAL_PASSWORD_RESET=true explicitly to enable this local-only operation.");
  }

  const email = String(process.argv[2] || "").trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Usage: ALLOW_LOCAL_PASSWORD_RESET=true npm run reset:local-password -- "registered-email@example.com"');
  }
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is required.");

  await mongoose.connect(process.env.MONGODB_URI);

  const user = await User.findOne({ email }).select("_id name email role");
  if (!user) {
    throw new Error("No account found for that email in the database configured by MONGODB_URI. Check the spelling and database.");
  }

  process.stdout.write("\nMINDCOMMON local password recovery\n");
  process.stdout.write("Account: " + user.name + " <" + user.email + ">\n");
  process.stdout.write("Current role: " + user.role + "\n");
  process.stdout.write("This will invalidate all existing sessions for this account.\n");

  const confirmation = await ask('Type RESET to continue: ');
  if (confirmation !== "RESET") throw new Error("Password reset cancelled.");

  const password = await askHidden("Enter a new password (minimum 12 characters; input is hidden): ");
  if (password.length < 12 || password.length > 128) {
    throw new Error("The new password must contain between 12 and 128 characters.");
  }

  const confirmationPassword = await askHidden("Confirm the new password: ");
  if (password !== confirmationPassword) throw new Error("The passwords do not match.");

  const passwordHash = await bcrypt.hash(password, 12);
  const updated = await User.findOneAndUpdate(
    { _id: user._id },
    {
      $set: {
        passwordHash,
        mustChangePassword: false,
        passwordChangedAt: new Date()
      },
      $inc: { sessionVersion: 1 }
    },
    { new: true }
  ).select("_id name email role");

  if (!updated) throw new Error("The account was not updated.");
  process.stdout.write("\nPassword updated successfully for " + updated.email + ".\n");
  process.stdout.write("All previous sessions have been invalidated. Sign in again using the new password.\n");
  process.stdout.write("Account role remains: " + updated.role + ". No role privileges were changed.\n");
}

main()
  .catch((error) => {
    process.stderr.write("\nPassword recovery failed: " + error.message + "\n");
    process.exitCode = 1;
  })
  .finally(async () => {
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
  });
