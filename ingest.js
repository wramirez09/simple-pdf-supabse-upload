#!/usr/bin/env node
import fs from "fs";
import path from "path";
import dotenv from "dotenv";
import pdf from "pdf-parse";
import { createClient } from "@supabase/supabase-js";

dotenv.config();

// Supabase client
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

// Config
const bucket = process.env.SUPABASE_BUCKET || "NoteDoctorAi - Agent app";
const table = process.env.SUPABASE_TABLE || "carelon_pdfs";

/**
 * Extracts all text from a PDF and stores it as one row
 */
async function processPDF(filePath) {
  const fileName = path.basename(filePath);
  console.log(`\n📄 Processing: ${fileName}`);

  const fileBuffer = fs.readFileSync(filePath);

  // 1️⃣ Upload PDF to Supabase Storage
  const { error: uploadError } = await supabase.storage
    .from(bucket)
    .upload(`uploads/${fileName}`, fileBuffer, {
      upsert: true,
      contentType: "application/pdf",
    });

  if (uploadError) {
    console.error(`❌ Upload failed for ${fileName}:`, uploadError.message);
    return;
  }
  console.log("✅ Uploaded to Supabase Storage");

  // 2️⃣ Extract full text from PDF
  const data = await pdf(fileBuffer, { max: 0 });
  const fullText = data.text.replace(/\s+/g, " ").trim();
  console.log(`📖 Extracted ${fullText.length} characters`);

  // 3️⃣ Insert one row per PDF
  const { data: inserted, error: insertError } = await supabase
    .from(table)
    .insert([
      {
        content: fullText,
        metadata: {
          source: fileName,
          length: fullText.length,
        },
      },
    ]);

  if (insertError) {
    console.error(`❌ Failed to insert row for ${fileName}:`, insertError.message);
  } else {
    console.log(`✅ Inserted row for ${fileName}, ${fullText.length} characters`);
  }
}

/**
 * Main runner — loops through all PDFs in a directory
 */
async function run() {
  const dirPath = process.argv[2];
  if (!dirPath) {
    console.error("Usage: node ingest-dir.js <directory-with-pdfs>");
    process.exit(1);
  }
  if (!fs.existsSync(dirPath)) {
    console.error(`❌ Directory not found: ${dirPath}`);
    process.exit(1);
  }

  const pdfFiles = fs.readdirSync(dirPath)
    .filter(f => f.toLowerCase().endsWith(".pdf"))
    .map(f => path.join(dirPath, f));

  if (pdfFiles.length === 0) {
    console.log("⚠️ No PDFs found in directory.");
    return;
  }

  console.log(`\n🚀 Found ${pdfFiles.length} PDF(s) in ${dirPath}`);

  for (const file of pdfFiles) {
    try {
      await processPDF(file);
    } catch (err) {
      console.error(`❌ Failed to process ${file}:`, err.message);
    }
  }

  console.log("\n🎉 All PDFs processed successfully!");
}

run();
