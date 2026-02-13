require("dotenv").config();
const fs = require("fs");
const path = require("path");
const db = require("../src/db");

const booksDir = path.resolve(__dirname, "../data/books");
fs.mkdirSync(booksDir, { recursive: true });

const txtPath = path.join(booksDir, "test_book.txt");

const content = `
Alice was beginning to get very tired of sitting by her sister on the bank.
So she was considering in her own mind whether the pleasure of making a daisy-chain would be worth the trouble.
The rabbit ran fast. The rabbit was late. The rabbit had a watch.
`.trim();

fs.writeFileSync(txtPath, content, "utf8");

const title = "Test Book - Alice & Rabbit";
const author = "Demo Author";
const wordCount = content.split(/\s+/).length;

// Insert into books
const insertBook = db.prepare(`
  INSERT INTO books (title, author, txt_path, word_count)
  VALUES (?, ?, ?, ?)
`);

const info = insertBook.run(title, author, txtPath, wordCount);
const bookId = info.lastInsertRowid;

// Insert into FTS
const insertFts = db.prepare(`
  INSERT INTO books_fts (title, author, content, book_id)
  VALUES (?, ?, ?, ?)
`);

insertFts.run(title, author, content, bookId);

console.log("Seeded book with ID:", bookId);
