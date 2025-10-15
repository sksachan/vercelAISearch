"use server"

import { GoogleGenerativeAI } from "@google/generative-ai"

// Initialize Gemini AI
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "")

// ---------------------------------------------------------------------------
// Gemini model helper – fall back to a safe default if the env var looks like
// an API-key (   AIza…   ) or is missing.
// ---------------------------------------------------------------------------
const DEFAULT_MODEL_ID = "gemini-1.5-flash-latest"

function getValidModelId() {
  const raw = (process.env.GEMINI_MODEL_ID ?? "").trim()
  // A Google API-key always starts with "AIza", so treat that as invalid here.
  if (!raw || raw.startsWith("AIza")) {
    return DEFAULT_MODEL_ID
  }
  return raw
}

interface AuditResult {
  url: string
  structuredData: {
    score: number
    hasJsonLd: boolean
    hasOpenGraph: boolean
    hasSchemaOrg: boolean
    details: string[]
  }
  staticHtml: {
    score: number
    contentAvailable: boolean
    jsDependent: boolean
    details: string[]
  }
  altText: {
    score: number
    totalImages: number
    imagesWithAlt: number
    descriptiveAlt: number
    details: string[]
  }
  intentCopy: {
    score: number
    intentAlignment: string
    actionWords: string[]
    clarity: number
    details: string[]
  }
  sitemapRobots: {
    score: number
    hasSitemap: boolean
    hasRobots: boolean
    sitemapAccessible: boolean
    robotsValid: boolean
    details: string[]
  }
  loadDependencies: {
    score: number
    renderBlocking: number
    thirdPartyScripts: number
    lazyLoadRisks: number
    details: string[]
  }
  gptVisibilityScore: number
  aiReadiness: {
    chatgptReady: boolean
    searchGenReady: boolean
    mobileOptimized: boolean
    desktopOptimized: boolean
  }
  recommendations: Array<{
    category: string
    priority: "critical" | "high" | "medium" | "low"
    issue: string
    recommendation: string
    example?: string
  }>
  geminiAnalysis: {
    feedback: Array<{
      row: number
      feedback: string
      recommendation: string
    }>
    score: number
    rationale: string
  }
}

async function fetchPageContent(url: string): Promise<string> {
  try {
    const response = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; WebsiteAuditBot/1.0)",
      },
    })

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`)
    }

    return await response.text()
  } catch (error) {
    console.error(`Error fetching ${url}:`, error)
    throw new Error(`Failed to fetch content from ${url}`)
  }
}

function analyzeStructuredData(html: string): AuditResult["structuredData"] {
  const hasJsonLd = html.includes("application/ld+json")
  const hasOpenGraph = html.includes('property="og:') || html.includes("property='og:")
  const hasSchemaOrg = html.includes("schema.org") || html.includes("itemscope") || html.includes("itemtype")

  const details: string[] = []
  if (!hasJsonLd) details.push("Missing JSON-LD structured data")
  if (!hasOpenGraph) details.push("Missing Open Graph meta tags")
  if (!hasSchemaOrg) details.push("Missing Schema.org markup")

  let score = 0
  if (hasJsonLd) score += 4
  if (hasOpenGraph) score += 3
  if (hasSchemaOrg) score += 3

  return {
    score: Math.min(score, 10),
    hasJsonLd,
    hasOpenGraph,
    hasSchemaOrg,
    details,
  }
}

function analyzeStaticHtml(html: string): AuditResult["staticHtml"] {
  // Check for content availability in static HTML
  const textContent = html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim()

  const contentAvailable = textContent.length > 500 // Reasonable content threshold
  const jsDependent =
    html.includes("document.write") || html.includes("innerHTML") || html.match(/React|Vue|Angular/i) !== null

  const details: string[] = []
  if (!contentAvailable) details.push("Insufficient content available in static HTML")
  if (jsDependent) details.push("Content appears to be JavaScript-dependent")

  let score = 0
  if (contentAvailable) score += 6
  if (!jsDependent) score += 4

  return {
    score: Math.min(score, 10),
    contentAvailable,
    jsDependent,
    details,
  }
}

function analyzeAltText(html: string): AuditResult["altText"] {
  const imgTags = html.match(/<img[^>]*>/gi) || []
  const totalImages = imgTags.length

  let imagesWithAlt = 0
  let descriptiveAlt = 0

  imgTags.forEach((img) => {
    const altMatch = img.match(/alt=["']([^"']*)["']/i)
    if (altMatch) {
      imagesWithAlt++
      const altText = altMatch[1].trim()
      if (altText.length > 10 && !altText.toLowerCase().includes("image")) {
        descriptiveAlt++
      }
    }
  })

  const details: string[] = []
  if (totalImages === 0) details.push("No images found")
  else if (imagesWithAlt < totalImages) details.push(`${totalImages - imagesWithAlt} images missing alt text`)
  if (descriptiveAlt < imagesWithAlt)
    details.push(`${imagesWithAlt - descriptiveAlt} images have non-descriptive alt text`)

  const score = totalImages === 0 ? 10 : Math.round((imagesWithAlt / totalImages) * 10)

  return {
    score,
    totalImages,
    imagesWithAlt,
    descriptiveAlt,
    details,
  }
}

function analyzeIntentCopy(html: string): AuditResult["intentCopy"] {
  const textContent = html
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .toLowerCase()

  const actionWords = ["buy", "purchase", "book", "learn", "discover", "get", "start", "try", "download", "subscribe"]
  const foundActionWords = actionWords.filter((word) => textContent.includes(word))

  // Simple intent analysis
  let intentAlignment = "unclear"
  if (textContent.includes("buy") || textContent.includes("purchase")) intentAlignment = "commercial"
  else if (textContent.includes("learn") || textContent.includes("discover")) intentAlignment = "informational"
  else if (textContent.includes("book") || textContent.includes("contact")) intentAlignment = "transactional"

  const clarity = Math.min(foundActionWords.length * 2, 10)
  const score = Math.min(foundActionWords.length * 1.5 + clarity * 0.5, 10)

  const details: string[] = []
  if (foundActionWords.length === 0) details.push("No clear action words found")
  if (intentAlignment === "unclear") details.push("User intent is unclear from content")

  return {
    score: Math.round(score),
    intentAlignment,
    actionWords: foundActionWords,
    clarity,
    details,
  }
}

async function analyzeSitemapRobots(url: string): Promise<AuditResult["sitemapRobots"]> {
  const baseUrl = new URL(url).origin

  let hasSitemap = false
  let hasRobots = false
  let sitemapAccessible = false
  let robotsValid = false

  try {
    // Check robots.txt
    const robotsResponse = await fetch(`${baseUrl}/robots.txt`)
    hasRobots = robotsResponse.ok
    if (hasRobots) {
      const robotsContent = await robotsResponse.text()
      robotsValid = robotsContent.includes("User-agent") || robotsContent.includes("Disallow")
      sitemapAccessible = robotsContent.includes("Sitemap:")
    }

    // Check sitemap.xml
    const sitemapResponse = await fetch(`${baseUrl}/sitemap.xml`)
    hasSitemap = sitemapResponse.ok
  } catch (error) {
    console.error("Error checking sitemap/robots:", error)
  }

  const details: string[] = []
  if (!hasRobots) details.push("robots.txt not found")
  if (!hasSitemap) details.push("sitemap.xml not found")
  if (!robotsValid) details.push("robots.txt format issues")
  if (!sitemapAccessible) details.push("Sitemap not referenced in robots.txt")

  let score = 0
  if (hasRobots) score += 3
  if (hasSitemap) score += 3
  if (robotsValid) score += 2
  if (sitemapAccessible) score += 2

  return {
    score: Math.min(score, 10),
    hasSitemap,
    hasRobots,
    sitemapAccessible,
    robotsValid,
    details,
  }
}

function analyzeLoadDependencies(html: string): AuditResult["loadDependencies"] {
  const scriptTags = html.match(/<script[^>]*>/gi) || []
  const linkTags = html.match(/<link[^>]*>/gi) || []

  let renderBlocking = 0
  let thirdPartyScripts = 0
  let lazyLoadRisks = 0

  // Analyze scripts
  scriptTags.forEach((script) => {
    if (script.includes("src=")) {
      const srcMatch = script.match(/src=["']([^"']*)["']/i)
      if (srcMatch) {
        const src = srcMatch[1]
        if (!src.startsWith("/") && !src.includes(new URL(html).hostname)) {
          thirdPartyScripts++
        }
      }
    }
    if (!script.includes("async") && !script.includes("defer")) {
      renderBlocking++
    }
  })

  // Analyze CSS
  linkTags.forEach((link) => {
    if (link.includes('rel="stylesheet"') && !link.includes("media=")) {
      renderBlocking++
    }
  })

  // Check for lazy loading
  if (!html.includes('loading="lazy"') && html.includes("<img")) {
    lazyLoadRisks = (html.match(/<img/gi) || []).length
  }

  const details: string[] = []
  if (renderBlocking > 0) details.push(`${renderBlocking} render-blocking resources`)
  if (thirdPartyScripts > 0) details.push(`${thirdPartyScripts} third-party scripts`)
  if (lazyLoadRisks > 0) details.push(`${lazyLoadRisks} images without lazy loading`)

  const score = Math.max(10 - renderBlocking - Math.floor(thirdPartyScripts / 2) - Math.floor(lazyLoadRisks / 3), 0)

  return {
    score,
    renderBlocking,
    thirdPartyScripts,
    lazyLoadRisks,
    details,
  }
}

function calculateGPTVisibilityScore(result: Partial<AuditResult>): number {
  const weights = {
    structuredData: 0.25,
    staticHtml: 0.2,
    altText: 0.15,
    intentCopy: 0.15,
    sitemapRobots: 0.15,
    loadDependencies: 0.1,
  }

  const score =
    (result.structuredData?.score || 0) * weights.structuredData +
    (result.staticHtml?.score || 0) * weights.staticHtml +
    (result.altText?.score || 0) * weights.altText +
    (result.intentCopy?.score || 0) * weights.intentCopy +
    (result.sitemapRobots?.score || 0) * weights.sitemapRobots +
    (result.loadDependencies?.score || 0) * weights.loadDependencies

  return Math.round(score * 10) / 10
}

function generateRecommendations(result: Partial<AuditResult>): AuditResult["recommendations"] {
  const recommendations: AuditResult["recommendations"] = []

  // Structured Data recommendations
  if (result.structuredData) {
    if (!result.structuredData.hasJsonLd) {
      recommendations.push({
        category: "Structured Data",
        priority: "critical",
        issue: "Missing JSON-LD structured data",
        recommendation: "Add JSON-LD structured data to help AI agents understand your content",
        example:
          '<script type="application/ld+json">{"@context": "https://schema.org", "@type": "Organization", "name": "Your Company"}</script>',
      })
    }
    if (!result.structuredData.hasOpenGraph) {
      recommendations.push({
        category: "Structured Data",
        priority: "high",
        issue: "Missing Open Graph meta tags",
        recommendation: "Add Open Graph tags for better social media and AI agent visibility",
        example: '<meta property="og:title" content="Your Page Title">',
      })
    }
  }

  // Static HTML recommendations
  if (result.staticHtml && !result.staticHtml.contentAvailable) {
    recommendations.push({
      category: "Static HTML",
      priority: "critical",
      issue: "Content not available in static HTML",
      recommendation: "Ensure important content is rendered in HTML, not just JavaScript",
      example: "Use server-side rendering or static generation for key content",
    })
  }

  // Alt text recommendations
  if (result.altText && result.altText.score < 8) {
    recommendations.push({
      category: "Accessibility",
      priority: "high",
      issue: "Images missing descriptive alt text",
      recommendation: "Add descriptive alt text to all images for better AI understanding",
      example: '<img src="product.jpg" alt="Red leather handbag with gold hardware">',
    })
  }

  return recommendations
}

async function getGeminiAnalysis(url: string, content: string): Promise<AuditResult["geminiAnalysis"]> {
  try {
    // ---------------------------------------------------------------------------
    // Always call Gemini with a valid v1 model id
    // ---------------------------------------------------------------------------
    const modelId = getValidModelId()
    const model = genAI.getGenerativeModel({ model: modelId })

    const prompt = `You are a helpful assistant scoring websites for machine readability. Given the following visible content from a product/service page, evaluate how well it communicates structured, machine-readable information for AI agents. Breakdown the feedback into 5 bullet points, with the row number, a column for feedback and a column for recommendation as a table. Be as specific and useful as possible. Avoid repetition and be precise and concise to the point of brevity. After the table, give a score out of 10 and a one sentence rationale.

URL: ${url}
Content: ${content.substring(0, 2000)}...`

    const result = await model.generateContent(prompt)
    const response = await result.response
    const text = response.text()

    // Parse the response to extract structured feedback
    const lines = text.split("\n").filter((line) => line.trim())
    const feedback: Array<{ row: number; feedback: string; recommendation: string }> = []

    const scoreMatch = text.match(/(\d+)\/10/)
    const score = scoreMatch ? Number.parseInt(scoreMatch[1]) : 5

    let rationale = text.split("rationale:").pop()?.trim() || "Analysis completed"
    if (rationale.includes("\n")) {
      rationale = rationale.split("\n")[0]
    }

    // Extract table data (simplified parsing)
    let rowNum = 1
    for (let i = 0; i < Math.min(5, lines.length); i++) {
      const line = lines[i]
      if (line.includes("|") || line.includes("-")) continue

      feedback.push({
        row: rowNum++,
        feedback: line.substring(0, 100) + (line.length > 100 ? "..." : ""),
        recommendation: `Improve ${line.split(" ")[0]?.toLowerCase() || "content"} structure for better AI readability`,
      })
    }

    // Ensure we have at least some feedback
    if (feedback.length === 0) {
      feedback.push({
        row: 1,
        feedback: "Content analysis completed",
        recommendation: "Continue monitoring AI readiness metrics",
      })
    }

    return {
      feedback: feedback.slice(0, 5),
      score,
      rationale,
    }
  } catch (error) {
    console.error("Gemini analysis error:", error)
    return {
      feedback: [
        {
          row: 1,
          feedback: "AI analysis temporarily unavailable",
          recommendation: "Please try again later or check API configuration",
        },
      ],
      score: 5,
      rationale: "Analysis could not be completed due to API limitations",
    }
  }
}

export async function auditWebsites(urls: string[]): Promise<AuditResult[]> {
  const results: AuditResult[] = []

  for (const url of urls) {
    try {
      console.log(`Auditing ${url}...`)

      // Fetch page content
      const html = await fetchPageContent(url)

      // Perform all analyses
      const structuredData = analyzeStructuredData(html)
      const staticHtml = analyzeStaticHtml(html)
      const altText = analyzeAltText(html)
      const intentCopy = analyzeIntentCopy(html)
      const sitemapRobots = await analyzeSitemapRobots(url)
      const loadDependencies = analyzeLoadDependencies(html)

      // Calculate composite score
      const partialResult = {
        structuredData,
        staticHtml,
        altText,
        intentCopy,
        sitemapRobots,
        loadDependencies,
      }

      const gptVisibilityScore = calculateGPTVisibilityScore(partialResult)

      // Generate recommendations
      const recommendations = generateRecommendations(partialResult)

      // AI readiness assessment
      const aiReadiness = {
        chatgptReady: structuredData.score >= 7 && staticHtml.score >= 7,
        searchGenReady: structuredData.score >= 6 && intentCopy.score >= 6,
        mobileOptimized: html.includes("viewport") && html.includes("responsive"),
        desktopOptimized: loadDependencies.score >= 6,
      }

      // Get Gemini analysis
      const textContent = html
        .replace(/<[^>]*>/g, " ")
        .replace(/\s+/g, " ")
        .trim()
      const geminiAnalysis = await getGeminiAnalysis(url, textContent)

      const result: AuditResult = {
        url,
        structuredData,
        staticHtml,
        altText,
        intentCopy,
        sitemapRobots,
        loadDependencies,
        gptVisibilityScore,
        aiReadiness,
        recommendations,
        geminiAnalysis,
      }

      results.push(result)
      console.log(`Completed audit for ${url}`)
    } catch (error) {
      console.error(`Error auditing ${url}:`, error)

      // Create a minimal error result
      const errorResult: AuditResult = {
        url,
        structuredData: {
          score: 0,
          hasJsonLd: false,
          hasOpenGraph: false,
          hasSchemaOrg: false,
          details: ["Failed to analyze"],
        },
        staticHtml: { score: 0, contentAvailable: false, jsDependent: true, details: ["Failed to analyze"] },
        altText: { score: 0, totalImages: 0, imagesWithAlt: 0, descriptiveAlt: 0, details: ["Failed to analyze"] },
        intentCopy: {
          score: 0,
          intentAlignment: "unknown",
          actionWords: [],
          clarity: 0,
          details: ["Failed to analyze"],
        },
        sitemapRobots: {
          score: 0,
          hasSitemap: false,
          hasRobots: false,
          sitemapAccessible: false,
          robotsValid: false,
          details: ["Failed to analyze"],
        },
        loadDependencies: {
          score: 0,
          renderBlocking: 0,
          thirdPartyScripts: 0,
          lazyLoadRisks: 0,
          details: ["Failed to analyze"],
        },
        gptVisibilityScore: 0,
        aiReadiness: { chatgptReady: false, searchGenReady: false, mobileOptimized: false, desktopOptimized: false },
        recommendations: [
          {
            category: "Error",
            priority: "critical",
            issue: "Unable to analyze website",
            recommendation: "Please check the URL and try again",
          },
        ],
        geminiAnalysis: {
          feedback: [{ row: 1, feedback: "Analysis failed", recommendation: "Check URL accessibility" }],
          score: 0,
          rationale: "Could not complete analysis due to technical issues",
        },
      }

      results.push(errorResult)
    }
  }

  return results
}
