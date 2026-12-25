const express = require("express");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_KEY = process.env.ADMIN_KEY || "future-admin-123";
const DATA_FILE = path.join(__dirname, "leads.json");

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

function readLeads() {
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify([], null, 2));
  }
  return JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
}

function writeLeads(leads) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(leads, null, 2));
}

function requireAdmin(req, res, next) {
  const key = req.header("x-admin-key");
  if (key !== ADMIN_KEY) {
    return res.status(401).json({ error: "Unauthorized: invalid admin key" });
  }
  next();
}

// Public webhook/form endpoint to capture website leads
app.post("/api/leads", (req, res) => {
  const { name, email, source = "Website Form", message = "" } = req.body;
  if (!name || !email) {
    return res.status(400).json({ error: "Name and email are required" });
  }

  const leads = readLeads();
  const newLead = {
    id: crypto.randomUUID(),
    name: String(name).trim(),
    email: String(email).trim(),
    source: String(source).trim(),
    status: "new",
    notes: message ? [{ text: String(message).trim(), createdAt: new Date().toISOString() }] : [],
    createdAt: new Date().toISOString()
  };

  leads.unshift(newLead);
  writeLeads(leads);
  res.status(201).json(newLead);
});

// Admin endpoints
app.get("/api/leads", requireAdmin, (req, res) => {
  const { status } = req.query;
  const leads = readLeads();
  const filtered = status && status !== "all" ? leads.filter((l) => l.status === status) : leads;
  res.json(filtered);
});

app.patch("/api/leads/:id", requireAdmin, (req, res) => {
  const { status, note } = req.body;
  const allowed = ["new", "contacted", "converted"];
  const leads = readLeads();
  const lead = leads.find((l) => l.id === req.params.id);

  if (!lead) return res.status(404).json({ error: "Lead not found" });
  if (status) {
    if (!allowed.includes(status)) return res.status(400).json({ error: "Invalid status" });
    lead.status = status;
  }
  if (note && String(note).trim()) {
    lead.notes.push({ text: String(note).trim(), createdAt: new Date().toISOString() });
  }

  writeLeads(leads);
  res.json(lead);
});

app.delete("/api/leads/:id", requireAdmin, (req, res) => {
  const leads = readLeads();
  const next = leads.filter((l) => l.id !== req.params.id);
  if (next.length === leads.length) return res.status(404).json({ error: "Lead not found" });
  writeLeads(next);
  res.json({ deleted: true });
});

app.listen(PORT, () => {
  console.log(`Mini CRM running on http://localhost:${PORT}`);
});
