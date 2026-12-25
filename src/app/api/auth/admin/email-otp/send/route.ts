import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import nodemailer from "nodemailer";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    
    // Normalize the email
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";

    if (!email) {
      return NextResponse.json({ error: "Email is required." }, { status: 400 });
    }

    // 1. Check if the email belongs to the OWNER
    const admin = await prisma.adminUser.findUnique({ where: { email } });
    
    if (!admin || admin.role !== "OWNER") {
      return NextResponse.json({ error: "Unauthorized. Owner email not found." }, { status: 401 });
    }

    // 2. Generate a 6-digit code
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    // 3. Save to database
    await prisma.adminEmailOtp.upsert({
      where: { email },
      update: { code, expiresAt },
      create: { email, code, expiresAt },
    });

    // --- DEBUGGING CHECKS ---
    console.log("Attempting to send email to:", email);
    console.log("Using SMTP User:", process.env.SMTP_EMAIL);

    if (!process.env.SMTP_EMAIL || !process.env.SMTP_PASSWORD) {
      console.error("Missing SMTP environment variables!");
      return NextResponse.json({ error: "Server configuration error." }, { status: 500 });
    }

    // 4. Setup Nodemailer
    const transporter = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 587,
      secure: false,
      auth: {
        user: process.env.SMTP_EMAIL,
        pass: process.env.SMTP_PASSWORD,
      },
    });

    // 5. Send the email
    const info = await transporter.sendMail({
      from: `"TENKIR BINGO" <${process.env.SMTP_EMAIL}>`,
      to: email,
      subject: "Your Login Verification Code",
      html: `<h2>Your code is: <b>${code}</b></h2><p>It expires in 10 minutes.</p>`,
    });

    // Log the success response from Gmail
    console.log("Email sent successfully. Gmail Response:", info.response);

    return NextResponse.json({ ok: true, message: "Code sent to email." });
    
  } catch (error) {
    console.error("Email send error:", error);
    return NextResponse.json(
      { error: "Could not send email. Check server logs." },
      { status: 500 }
    );
  }
}