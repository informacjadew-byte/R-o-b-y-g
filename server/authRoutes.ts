import { Router } from "express";

const router = Router();

// Endpoint do weryfikacji kodu dostępu
router.post("/verify-code", (req, res) => {
  const { code } = req.body;
  const correctCode = process.env.SCRAPER_PASSWORD || "scraper123";

  if (!code) {
    return res.status(400).json({ success: false, error: "Kod jest wymagany" });
  }

  if (code === correctCode) {
    // Generuj prosty token (w produkcji używaj JWT)
    const token = Buffer.from(code + Date.now()).toString("base64");
    
    return res.json({
      success: true,
      token,
      message: "Zalogowano pomyślnie",
    });
  } else {
    return res.status(401).json({ success: false, error: "Nieprawidłowy kod dostępu" });
  }
});

export default router;
