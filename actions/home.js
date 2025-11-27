"use server";

import { GoogleGenerativeAI } from "@google/generative-ai";
import { db } from "@/lib/prisma";

// Function to serialize car data
function serializeCarData(car) {
  return {
    ...car,
    price: car.price ? parseFloat(car.price.toString()) : 0,
    createdAt: car.createdAt?.toISOString(),
    updatedAt: car.updatedAt?.toISOString(),
  };
}

/**
 * Get featured cars for the homepage
 */
export async function getFeaturedCars(limit = 3) {
  try {
    const cars = await db.car.findMany({
      where: {
        featured: true,
        status: "AVAILABLE",
      },
      take: limit,
      orderBy: { createdAt: "desc" },
    });

    return cars.map(serializeCarData);
  } catch (error) {
    throw new Error("Error fetching featured cars:" + error.message);
  }
}

// Convert File to base64
async function fileToBase64(file) {
  const bytes = await file.arrayBuffer();
  return Buffer.from(bytes).toString("base64");
}

/**
 * Process car image with Gemini AI
 */
export async function processImageSearch(file) {
  try {
    const genAI = new GoogleGenerativeAI(
      process.env.GOOGLE_API_KEY
    );

    const model = genAI.getGenerativeModel({
      model: "gemini-2.0-flash",
    });

    const base64Image = await fileToBase64(file);

    const imagePart = {
      inlineData: {
        data: base64Image,
        mimeType: file.type,
      },
    };

    const prompt = `
      Analyze this car image and extract:
      - make
      - bodyType
      - color
      Return clean JSON ONLY:
      {
        "make": "",
        "bodyType": "",
        "color": "",
        "confidence": 0.0
      }
    `;

    const result = await model.generateContent({
      contents: [
        {
          role: "user",
          parts: [
            imagePart,
            { text: prompt }
          ],
        },
      ],
    });

    const text = result.response.text().trim();
    const cleaned = text.replace(/```(?:json)?\n?/g, "").trim();

    try {
      return {
        success: true,
        data: JSON.parse(cleaned),
      };
    } catch (parseError) {
      console.log("AI RAW:", text);
      return {
        success: false,
        error: "Failed to parse AI response",
      };
    }
  } catch (error) {
    throw new Error("AI Search error:" + error.message);
  }
}
