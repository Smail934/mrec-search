require("dotenv").config();
const fs = require("fs");
const db = require("../src/db");

function pickLine(text, key) {
  // cherche "Title:" ou "Author:" au début d’une ligne
  const re = new RegExp(`^${key}:\\s*(.+)\\s*$`, "im");
  const m = text.match(re);
  return m ? m[1].trim() : null;
}

function main() {
  const rows = db.prepare(`
    SELECT id, title, author, txt_path
    FROM books
  `).all();

  const updateBook = db.prepare(`UPDATE books SET title = ?, author = ? WHERE id = ?`);

  // on remplace l'entrée FTS pour garder la cohérence
  const deleteFts = db.prepare(`DELETE FROM books_fts WHERE book_id = ?`);
  const insertFts = db.prepare(`
    INSERT INTO books_fts (title, author, content, book_id)
    VALUES (?, ?, ?, ?)
  `);

  let fixed = 0;
  let scanned = 0;

  const tx = db.transaction(() => {
    for (const b of rows) {
      scanned++;

      // ne “répare” que si c’est un fallback
      const needsFix =
        !b.title ||
        b.title.startsWith("Book #") ||
        !b.author ||
        b.author === "Auteur inconnu";

      if (!needsFix) continue;

      let head = "";
      try {
        head = fs.readFileSync(b.txt_path, "utf8").slice(0, 6000);
      } catch {
        continue;
      }

      const title = pickLine(head, "Title") || b.title;
      const author = pickLine(head, "Author") || b.author;

      // si on n'a rien trouvé, on skip
      if (!title || title.startsWith("Book #")) continue;

      // update books
      updateBook.run(title, author, b.id);

      // update FTS (on garde le content actuel)
      const content = fs.readFileSync(b.txt_path, "utf8");
      deleteFts.run(b.id);
      insertFts.run(title, author, content, b.id);

      fixed++;
      if (fixed % 25 === 0) console.log(`Fixed: ${fixed}`);
    }
  });

  tx();

  console.log("DONE ✅");
  console.log("Scanned:", scanned);
  console.log("Fixed:", fixed);
}

main();
