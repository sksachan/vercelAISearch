"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Progress } from "@/components/ui/progress"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Loader2, Globe, Search, Bot, AlertTriangle, CheckCircle, XCircle } from "lucide-react"
import { auditWebsites } from "./actions/audit"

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

export default function AuditApp() {
  const [urls, setUrls] = useState(["", "", ""])
  const [results, setResults] = useState<AuditResult[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")

  const handleUrlChange = (index: number, value: string) => {
    const newUrls = [...urls]
    newUrls[index] = value
    setUrls(newUrls)
  }

  const handleAudit = async () => {
    const validUrls = urls.filter((url) => url.trim() !== "")
    if (validUrls.length === 0) {
      setError("Please enter at least one URL")
      return
    }

    setLoading(true)
    setError("")
    setResults([])

    try {
      const auditResults = await auditWebsites(validUrls)
      setResults(auditResults)
    } catch (err) {
      setError("Failed to perform audit. Please check your URLs and try again.")
      console.error("Audit error:", err)
    } finally {
      setLoading(false)
    }
  }

  const getScoreColor = (score: number) => {
    if (score >= 8) return "text-green-600"
    if (score >= 6) return "text-yellow-600"
    return "text-red-600"
  }

  const getScoreBadgeVariant = (score: number) => {
    if (score >= 8) return "default"
    if (score >= 6) return "secondary"
    return "destructive"
  }

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case "critical":
        return "destructive"
      case "high":
        return "destructive"
      case "medium":
        return "secondary"
      case "low":
        return "outline"
      default:
        return "outline"
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 p-4">
      <div className="max-w-7xl mx-auto">
        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold text-gray-900 mb-4">Website Agent Visibility Audit</h1>
          <p className="text-lg text-gray-600 max-w-3xl mx-auto">
            Comprehensive AI readiness assessment for machine-to-machine interaction, visibility, and readability
            powered by Google Gemini AI
          </p>
        </div>

        <Card className="mb-8">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Globe className="h-5 w-5" />
              URL Input & Comparison
            </CardTitle>
            <CardDescription>Enter up to 3 URLs for side-by-side comparison analysis</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {urls.map((url, index) => (
                <div key={index} className="flex items-center gap-2">
                  <span className="text-sm font-medium w-16">URL {index + 1}:</span>
                  <Input
                    placeholder="https://example.com"
                    value={url}
                    onChange={(e) => handleUrlChange(index, e.target.value)}
                    className="flex-1"
                  />
                </div>
              ))}

              {error && (
                <Alert variant="destructive">
                  <AlertTriangle className="h-4 w-4" />
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}

              <Button onClick={handleAudit} disabled={loading} className="w-full" size="lg">
                {loading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Analyzing Websites...
                  </>
                ) : (
                  <>
                    <Search className="mr-2 h-4 w-4" />
                    Start Audit Analysis
                  </>
                )}
              </Button>
            </div>
          </CardContent>
        </Card>

        {results.length > 0 && (
          <div className="space-y-8">
            {/* Overview Scores */}
            <Card>
              <CardHeader>
                <CardTitle>GPT Visibility Scores Overview</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {results.map((result, index) => (
                    <div key={index} className="text-center">
                      <h3 className="font-semibold mb-2 truncate">{result.url}</h3>
                      <div className={`text-4xl font-bold mb-2 ${getScoreColor(result.gptVisibilityScore)}`}>
                        {result.gptVisibilityScore}/10
                      </div>
                      <Progress value={result.gptVisibilityScore * 10} className="mb-2" />
                      <div className="flex justify-center gap-2">
                        {result.aiReadiness.chatgptReady && <Badge variant="default">ChatGPT Ready</Badge>}
                        {result.aiReadiness.searchGenReady && <Badge variant="default">Search Gen Ready</Badge>}
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Detailed Analysis */}
            <Tabs defaultValue="comparison" className="w-full">
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="comparison">Side-by-Side Comparison</TabsTrigger>
                <TabsTrigger value="recommendations">Recommendations</TabsTrigger>
                <TabsTrigger value="gemini-analysis">Gemini AI Analysis</TabsTrigger>
              </TabsList>

              <TabsContent value="comparison" className="space-y-6">
                {/* Structured Data */}
                <Card>
                  <CardHeader>
                    <CardTitle>Structured Data Analysis</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                      {results.map((result, index) => (
                        <div key={index} className="space-y-3">
                          <div className="flex items-center justify-between">
                            <h4 className="font-medium truncate">{result.url}</h4>
                            <Badge variant={getScoreBadgeVariant(result.structuredData.score)}>
                              {result.structuredData.score}/10
                            </Badge>
                          </div>
                          <div className="space-y-2">
                            <div className="flex items-center gap-2">
                              {result.structuredData.hasJsonLd ? (
                                <CheckCircle className="h-4 w-4 text-green-600" />
                              ) : (
                                <XCircle className="h-4 w-4 text-red-600" />
                              )}
                              <span className="text-sm">JSON-LD</span>
                            </div>
                            <div className="flex items-center gap-2">
                              {result.structuredData.hasOpenGraph ? (
                                <CheckCircle className="h-4 w-4 text-green-600" />
                              ) : (
                                <XCircle className="h-4 w-4 text-red-600" />
                              )}
                              <span className="text-sm">Open Graph</span>
                            </div>
                            <div className="flex items-center gap-2">
                              {result.structuredData.hasSchemaOrg ? (
                                <CheckCircle className="h-4 w-4 text-green-600" />
                              ) : (
                                <XCircle className="h-4 w-4 text-red-600" />
                              )}
                              <span className="text-sm">Schema.org</span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>

                {/* Static HTML Availability */}
                <Card>
                  <CardHeader>
                    <CardTitle>Static HTML Availability</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                      {results.map((result, index) => (
                        <div key={index} className="space-y-3">
                          <div className="flex items-center justify-between">
                            <h4 className="font-medium truncate">{result.url}</h4>
                            <Badge variant={getScoreBadgeVariant(result.staticHtml.score)}>
                              {result.staticHtml.score}/10
                            </Badge>
                          </div>
                          <div className="space-y-2">
                            <div className="flex items-center gap-2">
                              {result.staticHtml.contentAvailable ? (
                                <CheckCircle className="h-4 w-4 text-green-600" />
                              ) : (
                                <XCircle className="h-4 w-4 text-red-600" />
                              )}
                              <span className="text-sm">Content Available in HTML</span>
                            </div>
                            <div className="flex items-center gap-2">
                              {!result.staticHtml.jsDependent ? (
                                <CheckCircle className="h-4 w-4 text-green-600" />
                              ) : (
                                <XCircle className="h-4 w-4 text-red-600" />
                              )}
                              <span className="text-sm">Not JS Dependent</span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>

                {/* Alt Text Analysis */}
                <Card>
                  <CardHeader>
                    <CardTitle>Alt Text for Images</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                      {results.map((result, index) => (
                        <div key={index} className="space-y-3">
                          <div className="flex items-center justify-between">
                            <h4 className="font-medium truncate">{result.url}</h4>
                            <Badge variant={getScoreBadgeVariant(result.altText.score)}>
                              {result.altText.score}/10
                            </Badge>
                          </div>
                          <div className="space-y-2 text-sm">
                            <div>Total Images: {result.altText.totalImages}</div>
                            <div>With Alt Text: {result.altText.imagesWithAlt}</div>
                            <div>Descriptive Alt: {result.altText.descriptiveAlt}</div>
                            <Progress
                              value={(result.altText.imagesWithAlt / result.altText.totalImages) * 100}
                              className="h-2"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>

                {/* Intent-based Copy */}
                <Card>
                  <CardHeader>
                    <CardTitle>Intent-based Copy Analysis</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                      {results.map((result, index) => (
                        <div key={index} className="space-y-3">
                          <div className="flex items-center justify-between">
                            <h4 className="font-medium truncate">{result.url}</h4>
                            <Badge variant={getScoreBadgeVariant(result.intentCopy.score)}>
                              {result.intentCopy.score}/10
                            </Badge>
                          </div>
                          <div className="space-y-2 text-sm">
                            <div>Intent: {result.intentCopy.intentAlignment}</div>
                            <div>Clarity: {result.intentCopy.clarity}/10</div>
                            <div className="flex flex-wrap gap-1">
                              {result.intentCopy.actionWords.map((word, i) => (
                                <Badge key={i} variant="outline" className="text-xs">
                                  {word}
                                </Badge>
                              ))}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="recommendations" className="space-y-6">
                {results.map((result, index) => (
                  <Card key={index}>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <Bot className="h-5 w-5" />
                        Recommendations for {result.url}
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-4">
                        {result.recommendations.map((rec, i) => (
                          <div key={i} className="border rounded-lg p-4">
                            <div className="flex items-start justify-between mb-2">
                              <div className="flex items-center gap-2">
                                <Badge variant={getPriorityColor(rec.priority)}>{rec.priority.toUpperCase()}</Badge>
                                <span className="font-medium">{rec.category}</span>
                              </div>
                            </div>
                            <div className="space-y-2">
                              <div className="text-sm text-gray-600">
                                <strong>Issue:</strong> {rec.issue}
                              </div>
                              <div className="text-sm">
                                <strong>Recommendation:</strong> {rec.recommendation}
                              </div>
                              {rec.example && (
                                <div className="text-sm bg-gray-50 p-2 rounded">
                                  <strong>Example:</strong> {rec.example}
                                </div>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </TabsContent>

              <TabsContent value="gemini-analysis" className="space-y-6">
                {results.map((result, index) => (
                  <Card key={index}>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <Bot className="h-5 w-5" />
                        Gemini AI Analysis for {result.url}
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-4">
                        <div className="flex items-center gap-4">
                          <div className={`text-2xl font-bold ${getScoreColor(result.geminiAnalysis.score)}`}>
                            Score: {result.geminiAnalysis.score}/10
                          </div>
                          <div className="text-sm text-gray-600">{result.geminiAnalysis.rationale}</div>
                        </div>

                        <div className="overflow-x-auto">
                          <table className="w-full border-collapse border border-gray-300">
                            <thead>
                              <tr className="bg-gray-50">
                                <th className="border border-gray-300 p-2 text-left">Row</th>
                                <th className="border border-gray-300 p-2 text-left">Feedback</th>
                                <th className="border border-gray-300 p-2 text-left">Recommendation</th>
                              </tr>
                            </thead>
                            <tbody>
                              {result.geminiAnalysis.feedback.map((item, i) => (
                                <tr key={i}>
                                  <td className="border border-gray-300 p-2">{item.row}</td>
                                  <td className="border border-gray-300 p-2">{item.feedback}</td>
                                  <td className="border border-gray-300 p-2">{item.recommendation}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </TabsContent>
            </Tabs>
          </div>
        )}
      </div>
    </div>
  )
}
