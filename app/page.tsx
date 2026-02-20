'use client'

import React, { useState, useCallback, useMemo, useRef } from 'react'
import { callAIAgent, uploadFiles } from '@/lib/aiAgent'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { Skeleton } from '@/components/ui/skeleton'
import { Separator } from '@/components/ui/separator'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { FiSearch, FiX, FiChevronDown, FiChevronUp, FiUpload, FiTrash2, FiUsers, FiStar, FiBriefcase, FiHash, FiFilter, FiArrowUp, FiArrowDown, FiAward, FiInfo, FiAlertCircle, FiCheckCircle, FiLoader, FiZap, FiTarget, FiFileText, FiClipboard } from 'react-icons/fi'

// ── Types ──────────────────────────────────────────────────────────────
interface Candidate {
  name: string
  skills_score: number
  experience_score: number
  keyword_score: number
  overall_score: number
  justification: string
  key_skills: string[]
}

interface RankingResult {
  candidates: Candidate[]
  total_candidates: number
  job_summary: string
}

type SortField = 'overall_score' | 'skills_score' | 'experience_score' | 'keyword_score' | 'name'
type SortDirection = 'asc' | 'desc'
type InputMode = 'paste' | 'upload'

// ── Constants ──────────────────────────────────────────────────────────
const AGENT_ID = '6998279dad21b9c50a06f6e9'

const SAMPLE_SKILLS = ['React', 'TypeScript', 'Node.js', 'Python', 'AWS']
const SAMPLE_KEYWORDS = 'leadership, agile, scalable architecture, CI/CD'
const SAMPLE_CANDIDATE_TEXT = `John Smith
Senior Full-Stack Engineer with 8 years of experience in React, TypeScript, Node.js, and AWS. Led a team of 6 engineers at TechCorp to deliver a scalable microservices platform. Expert in agile methodologies, CI/CD pipelines, and cloud architecture. Proficient in Python for data automation scripts.

---

Sarah Johnson
Mid-level Frontend Developer with 4 years of experience specializing in React and TypeScript. Built responsive web applications at StartupXYZ. Familiar with AWS basics and agile workflows. Passionate about clean UI/UX and accessibility.

---

Michael Chen
Lead Software Architect with 12 years of experience. Expert in Python, AWS, Node.js, and distributed systems design. Directed engineering strategy for a 50-person team. Published author on scalable architecture patterns. Deep knowledge of CI/CD, Kubernetes, and infrastructure as code.

---

Emily Davis
Junior Developer with 1.5 years of experience. Skilled in React and basic TypeScript. Completed a bootcamp focused on frontend development. Eager learner with exposure to Node.js and Git. Participated in agile sprints during internship.

---

Alex Rivera
Senior Backend Engineer with 7 years of experience in Python, Node.js, and AWS. Built high-throughput data pipelines processing millions of events daily. Strong background in CI/CD automation, Docker, and leadership of cross-functional teams. Some React experience for internal tooling.`

// ── Helpers ────────────────────────────────────────────────────────────
function extractCandidates(result: any): RankingResult {
  const resp = result?.response?.result

  if (resp?.candidates && Array.isArray(resp.candidates)) {
    return { candidates: resp.candidates, total_candidates: resp.total_candidates || resp.candidates.length, job_summary: resp.job_summary || '' }
  }

  if (resp?.text) {
    try {
      const parsed = typeof resp.text === 'string' ? JSON.parse(resp.text) : resp.text
      if (parsed?.candidates && Array.isArray(parsed.candidates)) {
        return { candidates: parsed.candidates, total_candidates: parsed.total_candidates || parsed.candidates.length, job_summary: parsed.job_summary || '' }
      }
    } catch { /* ignore */ }
  }

  if (result?.response?.result && typeof result.response.result === 'object') {
    const keys = Object.keys(result.response.result)
    for (const key of keys) {
      const val = result.response.result[key]
      if (Array.isArray(val) && val.length > 0 && val[0]?.name && val[0]?.overall_score !== undefined) {
        return { candidates: val, total_candidates: val.length, job_summary: '' }
      }
    }
  }

  if (result?.raw_response) {
    try {
      const raw = typeof result.raw_response === 'string' ? JSON.parse(result.raw_response) : result.raw_response
      const walk = (obj: any): any => {
        if (!obj || typeof obj !== 'object') return null
        if (Array.isArray(obj.candidates)) return obj
        for (const v of Object.values(obj)) {
          const found = walk(v)
          if (found) return found
        }
        return null
      }
      const found = walk(raw)
      if (found) return { candidates: found.candidates, total_candidates: found.total_candidates || found.candidates.length, job_summary: found.job_summary || '' }
    } catch { /* ignore */ }
  }

  return { candidates: [], total_candidates: 0, job_summary: '' }
}

function getScoreColor(score: number): string {
  if (score >= 80) return 'bg-emerald-100 text-emerald-800 border-emerald-200'
  if (score >= 60) return 'bg-amber-100 text-amber-800 border-amber-200'
  if (score >= 40) return 'bg-orange-100 text-orange-800 border-orange-200'
  return 'bg-red-100 text-red-800 border-red-200'
}

function getOverallScoreColor(score: number): string {
  if (score >= 80) return 'bg-emerald-500 text-white'
  if (score >= 60) return 'bg-amber-500 text-white'
  if (score >= 40) return 'bg-orange-500 text-white'
  return 'bg-red-500 text-white'
}

function getRankBadge(rank: number): string {
  if (rank === 1) return 'bg-yellow-400 text-yellow-900'
  if (rank === 2) return 'bg-slate-300 text-slate-800'
  if (rank === 3) return 'bg-amber-600 text-white'
  return 'bg-slate-100 text-slate-600'
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### ')) return <h4 key={i} className="font-semibold text-sm mt-3 mb-1">{line.slice(4)}</h4>
        if (line.startsWith('## ')) return <h3 key={i} className="font-semibold text-base mt-3 mb-1">{line.slice(3)}</h3>
        if (line.startsWith('# ')) return <h2 key={i} className="font-bold text-lg mt-4 mb-2">{line.slice(2)}</h2>
        if (line.startsWith('- ') || line.startsWith('* ')) return <li key={i} className="ml-4 list-disc text-sm">{formatInline(line.slice(2))}</li>
        if (/^\d+\.\s/.test(line)) return <li key={i} className="ml-4 list-decimal text-sm">{formatInline(line.replace(/^\d+\.\s/, ''))}</li>
        if (!line.trim()) return <div key={i} className="h-1" />
        return <p key={i} className="text-sm">{formatInline(line)}</p>
      })}
    </div>
  )
}

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) => i % 2 === 1 ? <strong key={i} className="font-semibold">{part}</strong> : part)
}

// ── ErrorBoundary ──────────────────────────────────────────────────────
class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm">{this.state.error}</p>
            <button onClick={() => this.setState({ hasError: false, error: '' })} className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm">Try again</button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// ── SkillChipInput ─────────────────────────────────────────────────────
function SkillChipInput({ skills, setSkills }: { skills: string[]; setSkills: React.Dispatch<React.SetStateAction<string[]>> }) {
  const [inputValue, setInputValue] = useState('')

  const addSkill = useCallback(() => {
    const trimmed = inputValue.trim()
    if (trimmed && !skills.includes(trimmed) && skills.length < 15) {
      setSkills(prev => [...prev, trimmed])
      setInputValue('')
    }
  }, [inputValue, skills, setSkills])

  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      addSkill()
    }
  }, [addSkill])

  const removeSkill = useCallback((skill: string) => {
    setSkills(prev => prev.filter(s => s !== skill))
  }, [setSkills])

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <Input
          placeholder="Type a skill and press Enter..."
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onKeyDown={handleKeyDown}
          className="flex-1 rounded-xl bg-white/60 backdrop-blur-sm border-border"
        />
        <Button variant="outline" size="sm" onClick={addSkill} disabled={!inputValue.trim() || skills.length >= 15} className="rounded-xl">
          Add
        </Button>
      </div>
      {skills.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {skills.map(skill => (
            <Badge key={skill} variant="secondary" className="rounded-lg px-2.5 py-1 text-xs font-medium flex items-center gap-1 bg-primary/10 text-primary border-primary/20">
              {skill}
              <button onClick={() => removeSkill(skill)} className="ml-0.5 hover:text-destructive transition-colors"><FiX className="w-3 h-3" /></button>
            </Badge>
          ))}
        </div>
      )}
      <p className="text-xs text-muted-foreground">{skills.length}/15 skills added</p>
    </div>
  )
}

// ── WeightSliders ──────────────────────────────────────────────────────
function WeightSliders({ weights, setWeights }: { weights: { skills: number; experience: number; keywords: number }; setWeights: React.Dispatch<React.SetStateAction<{ skills: number; experience: number; keywords: number }>> }) {
  const handleChange = useCallback((field: 'skills' | 'experience' | 'keywords', newValue: number) => {
    setWeights(prev => {
      const otherFields = (['skills', 'experience', 'keywords'] as const).filter(f => f !== field)
      const remaining = 100 - newValue
      const otherTotal = prev[otherFields[0]] + prev[otherFields[1]]

      if (otherTotal === 0) {
        return { ...prev, [field]: newValue, [otherFields[0]]: Math.round(remaining / 2), [otherFields[1]]: remaining - Math.round(remaining / 2) }
      }

      const ratio0 = prev[otherFields[0]] / otherTotal
      const val0 = Math.round(remaining * ratio0)
      const val1 = remaining - val0

      return { ...prev, [field]: newValue, [otherFields[0]]: val0, [otherFields[1]]: val1 }
    })
  }, [setWeights])

  const items = [
    { key: 'skills' as const, label: 'Skills', icon: <FiZap className="w-3.5 h-3.5" /> },
    { key: 'experience' as const, label: 'Experience', icon: <FiBriefcase className="w-3.5 h-3.5" /> },
    { key: 'keywords' as const, label: 'Keywords', icon: <FiHash className="w-3.5 h-3.5" /> },
  ]

  return (
    <div className="space-y-4">
      {items.map(item => (
        <div key={item.key} className="space-y-1.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-sm font-medium text-foreground">
              {item.icon}
              {item.label}
            </div>
            <span className="text-sm font-semibold text-primary tabular-nums">{weights[item.key]}%</span>
          </div>
          <Slider
            value={[weights[item.key]]}
            onValueChange={([v]) => handleChange(item.key, v)}
            min={0}
            max={100}
            step={1}
            className="w-full"
          />
        </div>
      ))}
      <p className="text-xs text-muted-foreground text-center">Total: {weights.skills + weights.experience + weights.keywords}%</p>
    </div>
  )
}

// ── FileDropZone ───────────────────────────────────────────────────────
function FileDropZone({ file, setFile }: { file: File | null; setFile: React.Dispatch<React.SetStateAction<File | null>> }) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragOver, setDragOver] = useState(false)

  const handleFile = useCallback((f: File) => {
    if (f.size > 5 * 1024 * 1024) return
    const ext = f.name.split('.').pop()?.toLowerCase()
    if (ext === 'csv' || ext === 'txt') {
      setFile(f)
    }
  }, [setFile])

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setDragOver(false)
    const f = e.dataTransfer.files[0]
    if (f) handleFile(f)
  }, [handleFile])

  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
      onClick={() => inputRef.current?.click()}
      className={`relative rounded-xl border-2 border-dashed p-8 text-center cursor-pointer transition-all duration-200 ${dragOver ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50 hover:bg-muted/30'}`}
    >
      <input ref={inputRef} type="file" accept=".csv,.txt" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f) }} />
      {file ? (
        <div className="flex items-center justify-center gap-3">
          <FiFileText className="w-8 h-8 text-primary" />
          <div className="text-left">
            <p className="text-sm font-medium text-foreground">{file.name}</p>
            <p className="text-xs text-muted-foreground">{(file.size / 1024).toFixed(1)} KB</p>
          </div>
          <button onClick={(e) => { e.stopPropagation(); setFile(null) }} className="ml-2 p-1 rounded-md hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors">
            <FiX className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          <FiUpload className="w-10 h-10 text-muted-foreground mx-auto" />
          <p className="text-sm font-medium text-foreground">Drop a file here or click to browse</p>
          <p className="text-xs text-muted-foreground">CSV or TXT files, max 5MB</p>
        </div>
      )}
    </div>
  )
}

// ── ScoreBadge ─────────────────────────────────────────────────────────
function ScoreBadge({ score, large }: { score: number; large?: boolean }) {
  const displayScore = typeof score === 'number' ? Math.round(score) : 0
  if (large) {
    return (
      <span className={`inline-flex items-center justify-center rounded-xl px-3 py-1.5 text-base font-bold ${getOverallScoreColor(displayScore)}`}>
        {displayScore}
      </span>
    )
  }
  return (
    <span className={`inline-flex items-center justify-center rounded-lg px-2 py-0.5 text-xs font-semibold border ${getScoreColor(displayScore)}`}>
      {displayScore}
    </span>
  )
}

// ── ResultsTable ───────────────────────────────────────────────────────
function ResultsTable({ candidates, sortField, sortDir, onSort, expandedRow, setExpandedRow }: {
  candidates: Candidate[]
  sortField: SortField
  sortDir: SortDirection
  onSort: (field: SortField) => void
  expandedRow: number | null
  setExpandedRow: React.Dispatch<React.SetStateAction<number | null>>
}) {
  const sortableHeaders: { field: SortField; label: string; icon: React.ReactNode }[] = [
    { field: 'name', label: 'Candidate', icon: <FiUsers className="w-3.5 h-3.5" /> },
    { field: 'skills_score', label: 'Skills', icon: <FiZap className="w-3.5 h-3.5" /> },
    { field: 'experience_score', label: 'Experience', icon: <FiBriefcase className="w-3.5 h-3.5" /> },
    { field: 'keyword_score', label: 'Keywords', icon: <FiHash className="w-3.5 h-3.5" /> },
    { field: 'overall_score', label: 'Overall', icon: <FiAward className="w-3.5 h-3.5" /> },
  ]

  return (
    <Table>
      <TableHeader>
        <TableRow className="bg-muted/30 hover:bg-muted/30">
          <TableHead className="w-16 text-center font-semibold">Rank</TableHead>
          {sortableHeaders.map(h => (
            <TableHead key={h.field} className="cursor-pointer select-none hover:bg-muted/50 transition-colors" onClick={() => onSort(h.field)}>
              <div className="flex items-center gap-1.5">
                {h.icon}
                <span className="font-semibold">{h.label}</span>
                {sortField === h.field && (sortDir === 'asc' ? <FiArrowUp className="w-3 h-3 text-primary" /> : <FiArrowDown className="w-3 h-3 text-primary" />)}
              </div>
            </TableHead>
          ))}
          <TableHead className="font-semibold">Key Skills</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {candidates.map((candidate, idx) => (
          <React.Fragment key={`${candidate?.name ?? 'unknown'}-${idx}`}>
            <TableRow
              className="cursor-pointer hover:bg-primary/5 transition-colors"
              onClick={() => setExpandedRow(expandedRow === idx ? null : idx)}
            >
              <TableCell className="text-center">
                <span className={`inline-flex items-center justify-center w-8 h-8 rounded-full text-sm font-bold ${getRankBadge(idx + 1)}`}>
                  {idx + 1}
                </span>
              </TableCell>
              <TableCell>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-foreground">{candidate?.name ?? 'Unknown'}</span>
                  {expandedRow === idx ? <FiChevronUp className="w-4 h-4 text-muted-foreground" /> : <FiChevronDown className="w-4 h-4 text-muted-foreground" />}
                </div>
              </TableCell>
              <TableCell><ScoreBadge score={candidate?.skills_score ?? 0} /></TableCell>
              <TableCell><ScoreBadge score={candidate?.experience_score ?? 0} /></TableCell>
              <TableCell><ScoreBadge score={candidate?.keyword_score ?? 0} /></TableCell>
              <TableCell><ScoreBadge score={candidate?.overall_score ?? 0} large /></TableCell>
              <TableCell>
                <div className="flex flex-wrap gap-1 max-w-xs">
                  {Array.isArray(candidate?.key_skills) && candidate.key_skills.slice(0, 4).map((skill, si) => (
                    <Badge key={si} variant="outline" className="text-xs rounded-md">{skill}</Badge>
                  ))}
                  {Array.isArray(candidate?.key_skills) && candidate.key_skills.length > 4 && (
                    <Badge variant="outline" className="text-xs rounded-md text-muted-foreground">+{candidate.key_skills.length - 4}</Badge>
                  )}
                </div>
              </TableCell>
            </TableRow>
            {expandedRow === idx && (
              <TableRow className="bg-muted/20 hover:bg-muted/20">
                <TableCell colSpan={7}>
                  <div className="px-4 py-3 space-y-3">
                    <div>
                      <h4 className="text-sm font-semibold text-foreground mb-1">Justification</h4>
                      <div className="text-sm text-muted-foreground leading-relaxed">
                        {renderMarkdown(candidate?.justification ?? 'No justification provided.')}
                      </div>
                    </div>
                    {Array.isArray(candidate?.key_skills) && candidate.key_skills.length > 0 && (
                      <div>
                        <h4 className="text-sm font-semibold text-foreground mb-1">All Skills</h4>
                        <div className="flex flex-wrap gap-1.5">
                          {candidate.key_skills.map((skill, si) => (
                            <Badge key={si} variant="secondary" className="text-xs rounded-md">{skill}</Badge>
                          ))}
                        </div>
                      </div>
                    )}
                    <div className="flex gap-6 pt-1">
                      <div className="text-center">
                        <p className="text-xs text-muted-foreground mb-0.5">Skills</p>
                        <ScoreBadge score={candidate?.skills_score ?? 0} />
                      </div>
                      <div className="text-center">
                        <p className="text-xs text-muted-foreground mb-0.5">Experience</p>
                        <ScoreBadge score={candidate?.experience_score ?? 0} />
                      </div>
                      <div className="text-center">
                        <p className="text-xs text-muted-foreground mb-0.5">Keywords</p>
                        <ScoreBadge score={candidate?.keyword_score ?? 0} />
                      </div>
                      <div className="text-center">
                        <p className="text-xs text-muted-foreground mb-0.5">Overall</p>
                        <ScoreBadge score={candidate?.overall_score ?? 0} large />
                      </div>
                    </div>
                  </div>
                </TableCell>
              </TableRow>
            )}
          </React.Fragment>
        ))}
      </TableBody>
    </Table>
  )
}

// ── LoadingSkeleton ────────────────────────────────────────────────────
function LoadingSkeleton() {
  return (
    <div className="space-y-3">
      {[1, 2, 3, 4, 5].map(i => (
        <div key={i} className="flex items-center gap-4 px-4 py-3">
          <Skeleton className="w-8 h-8 rounded-full" />
          <Skeleton className="h-4 w-32 rounded-lg" />
          <Skeleton className="h-5 w-12 rounded-lg" />
          <Skeleton className="h-5 w-12 rounded-lg" />
          <Skeleton className="h-5 w-12 rounded-lg" />
          <Skeleton className="h-7 w-14 rounded-xl" />
          <div className="flex gap-1 flex-1">
            <Skeleton className="h-5 w-16 rounded-md" />
            <Skeleton className="h-5 w-14 rounded-md" />
            <Skeleton className="h-5 w-18 rounded-md" />
          </div>
        </div>
      ))}
    </div>
  )
}

// ── AgentStatusCard ────────────────────────────────────────────────────
function AgentStatusCard({ activeAgentId }: { activeAgentId: string | null }) {
  return (
    <Card className="rounded-xl backdrop-blur-md bg-white/75 border border-white/[0.18] shadow-md">
      <CardContent className="p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className={`w-2.5 h-2.5 rounded-full ${activeAgentId ? 'bg-amber-400 animate-pulse' : 'bg-emerald-400'}`} />
            <div>
              <p className="text-sm font-semibold text-foreground">Candidate Ranker Agent</p>
              <p className="text-xs text-muted-foreground">Analyzes and scores candidates against job requirements</p>
            </div>
          </div>
          <Badge variant="outline" className="rounded-lg text-xs">
            {activeAgentId ? 'Processing' : 'Ready'}
          </Badge>
        </div>
      </CardContent>
    </Card>
  )
}

// ── Main Page ──────────────────────────────────────────────────────────
export default function Page() {
  // Requirements state
  const [skills, setSkills] = useState<string[]>([])
  const [experienceLevel, setExperienceLevel] = useState<string>('')
  const [keywords, setKeywords] = useState('')
  const [weights, setWeights] = useState({ skills: 33, experience: 33, keywords: 34 })

  // Candidate input state
  const [inputMode, setInputMode] = useState<InputMode>('paste')
  const [candidateText, setCandidateText] = useState('')
  const [uploadedFile, setUploadedFile] = useState<File | null>(null)

  // Results state
  const [results, setResults] = useState<RankingResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)

  // Sorting & filtering
  const [sortField, setSortField] = useState<SortField>('overall_score')
  const [sortDir, setSortDir] = useState<SortDirection>('desc')
  const [expandedRow, setExpandedRow] = useState<number | null>(null)
  const [minScore, setMinScore] = useState(0)
  const [searchName, setSearchName] = useState('')
  const [filterSkill, setFilterSkill] = useState('')

  // Sample data toggle
  const [showSample, setShowSample] = useState(false)

  // Apply sample data
  const handleSampleToggle = useCallback((checked: boolean) => {
    setShowSample(checked)
    if (checked) {
      setSkills(SAMPLE_SKILLS)
      setExperienceLevel('senior')
      setKeywords(SAMPLE_KEYWORDS)
      setCandidateText(SAMPLE_CANDIDATE_TEXT)
      setInputMode('paste')
      setUploadedFile(null)
    } else {
      setSkills([])
      setExperienceLevel('')
      setKeywords('')
      setCandidateText('')
      setUploadedFile(null)
      setResults(null)
      setError(null)
      setSuccessMsg(null)
    }
  }, [])

  // Check readiness
  const hasRequirements = skills.length > 0 || experienceLevel || keywords.trim()
  const hasCandidates = inputMode === 'paste' ? candidateText.trim().length > 0 : uploadedFile !== null
  const canSubmit = hasRequirements && hasCandidates && !loading

  // Sort handler
  const handleSort = useCallback((field: SortField) => {
    if (sortField === field) {
      setSortDir(prev => prev === 'asc' ? 'desc' : 'asc')
    } else {
      setSortField(field)
      setSortDir(field === 'name' ? 'asc' : 'desc')
    }
    setExpandedRow(null)
  }, [sortField])

  // Filtered and sorted candidates
  const processedCandidates = useMemo(() => {
    if (!results?.candidates || !Array.isArray(results.candidates)) return []

    let filtered = results.candidates.filter(c => {
      if (!c) return false
      const score = typeof c.overall_score === 'number' ? c.overall_score : 0
      if (score < minScore) return false
      if (searchName && !(c.name ?? '').toLowerCase().includes(searchName.toLowerCase())) return false
      const activeSkillFilter = filterSkill && filterSkill !== 'all' ? filterSkill : ''
      if (activeSkillFilter && Array.isArray(c.key_skills) && !c.key_skills.some(s => (s ?? '').toLowerCase().includes(activeSkillFilter.toLowerCase()))) return false
      if (activeSkillFilter && !Array.isArray(c.key_skills)) return false
      return true
    })

    filtered.sort((a, b) => {
      let aVal: string | number = 0
      let bVal: string | number = 0

      if (sortField === 'name') {
        aVal = (a?.name ?? '').toLowerCase()
        bVal = (b?.name ?? '').toLowerCase()
        return sortDir === 'asc' ? (aVal < bVal ? -1 : aVal > bVal ? 1 : 0) : (aVal > bVal ? -1 : aVal < bVal ? 1 : 0)
      }

      aVal = typeof a?.[sortField] === 'number' ? a[sortField] : 0
      bVal = typeof b?.[sortField] === 'number' ? b[sortField] : 0
      return sortDir === 'asc' ? (aVal as number) - (bVal as number) : (bVal as number) - (aVal as number)
    })

    return filtered
  }, [results, sortField, sortDir, minScore, searchName, filterSkill])

  // All unique skills from results
  const allSkills = useMemo(() => {
    if (!results?.candidates || !Array.isArray(results.candidates)) return []
    const skillSet = new Set<string>()
    results.candidates.forEach(c => {
      if (Array.isArray(c?.key_skills)) {
        c.key_skills.forEach(s => { if (s) skillSet.add(s) })
      }
    })
    return Array.from(skillSet).sort()
  }, [results])

  // Submit handler
  const handleRank = useCallback(async () => {
    setLoading(true)
    setError(null)
    setSuccessMsg(null)
    setActiveAgentId(AGENT_ID)
    setExpandedRow(null)

    try {
      const expLabel = experienceLevel === 'junior' ? 'Junior (0-2 years)'
        : experienceLevel === 'mid' ? 'Mid-Level (3-5 years)'
        : experienceLevel === 'senior' ? 'Senior (6-10 years)'
        : experienceLevel === 'lead' ? 'Lead (10+ years)'
        : 'Not specified'

      const message = `## Job Requirements
- Required Skills: ${skills.length > 0 ? skills.join(', ') : 'Not specified'}
- Experience Level: ${expLabel}
- Keywords: ${keywords || 'None'}
- Scoring Weights: Skills ${weights.skills}%, Experience ${weights.experience}%, Keywords ${weights.keywords}%

## Candidate Profiles
${inputMode === 'paste' ? candidateText : 'See attached file for candidate profiles.'}

Please analyze each candidate and return a JSON object with: candidates array (each with name, skills_score 0-100, experience_score 0-100, keyword_score 0-100, overall_score 0-100, justification, key_skills array), total_candidates count, and job_summary.`

      let result
      if (inputMode === 'upload' && uploadedFile) {
        const uploadResult = await uploadFiles(uploadedFile)
        if (uploadResult.success && Array.isArray(uploadResult.asset_ids) && uploadResult.asset_ids.length > 0) {
          result = await callAIAgent(message, AGENT_ID, { assets: uploadResult.asset_ids })
        } else {
          setError('File upload failed. Please try again or paste candidate text directly.')
          setLoading(false)
          setActiveAgentId(null)
          return
        }
      } else {
        result = await callAIAgent(message, AGENT_ID)
      }

      if (result?.success) {
        const extracted = extractCandidates(result)
        if (extracted.candidates.length > 0) {
          setResults(extracted)
          setSuccessMsg(`Successfully ranked ${extracted.candidates.length} candidate${extracted.candidates.length !== 1 ? 's' : ''}.`)
          setSortField('overall_score')
          setSortDir('desc')
        } else {
          setError('The agent returned no candidate rankings. Please check your input and try again.')
        }
      } else {
        setError(result?.error ?? 'Failed to get rankings from the agent. Please try again.')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An unexpected error occurred.')
    } finally {
      setLoading(false)
      setActiveAgentId(null)
    }
  }, [skills, experienceLevel, keywords, weights, inputMode, candidateText, uploadedFile])

  // Clear all
  const handleClear = useCallback(() => {
    setSkills([])
    setExperienceLevel('')
    setKeywords('')
    setWeights({ skills: 33, experience: 33, keywords: 34 })
    setCandidateText('')
    setUploadedFile(null)
    setResults(null)
    setError(null)
    setSuccessMsg(null)
    setShowSample(false)
    setExpandedRow(null)
    setMinScore(0)
    setSearchName('')
    setFilterSkill('')
  }, [])

  return (
    <ErrorBoundary>
      <TooltipProvider>
        <div className="min-h-screen bg-gradient-to-br from-[hsl(210,20%,97%)] via-[hsl(220,25%,95%)] to-[hsl(200,20%,96%)] text-foreground">
          {/* Header */}
          <header className="sticky top-0 z-30 backdrop-blur-lg bg-white/70 border-b border-white/[0.18] shadow-sm">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-primary flex items-center justify-center">
                    <FiTarget className="w-5 h-5 text-primary-foreground" />
                  </div>
                  <div>
                    <h1 className="text-xl font-bold tracking-tight text-foreground leading-tight">LinkedIn Applicant Ranker</h1>
                    <p className="text-sm text-muted-foreground leading-relaxed">Configure requirements, add candidates, and get AI-powered rankings</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Label htmlFor="sample-toggle" className="text-sm text-muted-foreground cursor-pointer">Sample Data</Label>
                  <Switch id="sample-toggle" checked={showSample} onCheckedChange={handleSampleToggle} />
                </div>
              </div>
            </div>
          </header>

          <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
            {/* Two-Column Workspace */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Left: Requirements Config */}
              <Card className="rounded-xl backdrop-blur-md bg-white/75 border border-white/[0.18] shadow-md">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base font-semibold tracking-tight">
                    <FiFilter className="w-4 h-4 text-primary" />
                    Job Requirements
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-5">
                  {/* Skills */}
                  <div className="space-y-1.5">
                    <Label className="text-sm font-medium flex items-center gap-1.5">
                      <FiZap className="w-3.5 h-3.5 text-primary" />
                      Required Skills
                    </Label>
                    <SkillChipInput skills={skills} setSkills={setSkills} />
                  </div>

                  <Separator />

                  {/* Experience Level */}
                  <div className="space-y-1.5">
                    <Label className="text-sm font-medium flex items-center gap-1.5">
                      <FiBriefcase className="w-3.5 h-3.5 text-primary" />
                      Experience Level
                    </Label>
                    <Select value={experienceLevel} onValueChange={setExperienceLevel}>
                      <SelectTrigger className="rounded-xl bg-white/60 backdrop-blur-sm">
                        <SelectValue placeholder="Select experience level..." />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="junior">Junior (0-2 years)</SelectItem>
                        <SelectItem value="mid">Mid-Level (3-5 years)</SelectItem>
                        <SelectItem value="senior">Senior (6-10 years)</SelectItem>
                        <SelectItem value="lead">Lead (10+ years)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <Separator />

                  {/* Keywords */}
                  <div className="space-y-1.5">
                    <Label className="text-sm font-medium flex items-center gap-1.5">
                      <FiHash className="w-3.5 h-3.5 text-primary" />
                      Keywords
                    </Label>
                    <Input
                      placeholder="e.g. leadership, agile, cloud architecture"
                      value={keywords}
                      onChange={(e) => setKeywords(e.target.value)}
                      className="rounded-xl bg-white/60 backdrop-blur-sm"
                    />
                    <p className="text-xs text-muted-foreground">Comma-separated keywords to match against candidate profiles</p>
                  </div>

                  <Separator />

                  {/* Weight Sliders */}
                  <div className="space-y-1.5">
                    <Label className="text-sm font-medium flex items-center gap-1.5">
                      <FiStar className="w-3.5 h-3.5 text-primary" />
                      Scoring Weights
                    </Label>
                    <WeightSliders weights={weights} setWeights={setWeights} />
                  </div>
                </CardContent>
              </Card>

              {/* Right: Candidate Input */}
              <Card className="rounded-xl backdrop-blur-md bg-white/75 border border-white/[0.18] shadow-md">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <CardTitle className="flex items-center gap-2 text-base font-semibold tracking-tight">
                      <FiUsers className="w-4 h-4 text-primary" />
                      Candidate Profiles
                    </CardTitle>
                    <div className="flex items-center gap-2 bg-muted/50 rounded-lg p-0.5">
                      <button
                        onClick={() => setInputMode('paste')}
                        className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all ${inputMode === 'paste' ? 'bg-white shadow-sm text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
                      >
                        <span className="flex items-center gap-1.5"><FiClipboard className="w-3 h-3" /> Paste Text</span>
                      </button>
                      <button
                        onClick={() => setInputMode('upload')}
                        className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all ${inputMode === 'upload' ? 'bg-white shadow-sm text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
                      >
                        <span className="flex items-center gap-1.5"><FiUpload className="w-3 h-3" /> Upload File</span>
                      </button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  {inputMode === 'paste' ? (
                    <div className="space-y-1.5">
                      <Textarea
                        placeholder="Paste LinkedIn profile summaries here (separate candidates with ---)"
                        value={candidateText}
                        onChange={(e) => setCandidateText(e.target.value)}
                        rows={16}
                        className="rounded-xl bg-white/60 backdrop-blur-sm resize-none text-sm leading-relaxed font-sans"
                      />
                      <p className="text-xs text-muted-foreground">
                        {candidateText.trim() ? `${candidateText.split('---').filter(s => s.trim()).length} candidate(s) detected` : 'Separate multiple candidates with --- on a new line'}
                      </p>
                    </div>
                  ) : (
                    <FileDropZone file={uploadedFile} setFile={setUploadedFile} />
                  )}

                  {/* Info box */}
                  <div className="rounded-xl bg-primary/5 border border-primary/10 p-3 flex gap-2.5">
                    <FiInfo className="w-4 h-4 text-primary mt-0.5 flex-shrink-0" />
                    <div className="text-xs text-muted-foreground leading-relaxed">
                      <p className="font-medium text-foreground mb-0.5">Tips for best results</p>
                      <p>Include full profile summaries with job titles, years of experience, skills, and accomplishments. Use --- to separate different candidates.</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Action Bar */}
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span>
                      <Button
                        onClick={handleRank}
                        disabled={!canSubmit}
                        className="rounded-xl px-8 py-2.5 font-semibold shadow-md"
                        size="lg"
                      >
                        {loading ? (
                          <span className="flex items-center gap-2"><FiLoader className="w-4 h-4 animate-spin" /> Analyzing Candidates...</span>
                        ) : (
                          <span className="flex items-center gap-2"><FiAward className="w-4 h-4" /> Rank Candidates</span>
                        )}
                      </Button>
                    </span>
                  </TooltipTrigger>
                  {!canSubmit && !loading && (
                    <TooltipContent>
                      <p>{!hasRequirements && !hasCandidates ? 'Add job requirements and candidate profiles' : !hasRequirements ? 'Add at least one requirement (skills, experience, or keywords)' : 'Add candidate profiles to analyze'}</p>
                    </TooltipContent>
                  )}
                </Tooltip>

                <Button variant="ghost" onClick={handleClear} className="rounded-xl text-muted-foreground hover:text-foreground">
                  <FiTrash2 className="w-4 h-4 mr-1.5" /> Clear All
                </Button>
              </div>

              {/* Status messages */}
              <div className="flex items-center gap-2">
                {error && (
                  <div className="flex items-center gap-2 text-sm text-red-600 bg-red-50 px-3 py-1.5 rounded-lg border border-red-200">
                    <FiAlertCircle className="w-4 h-4 flex-shrink-0" />
                    <span className="max-w-xs truncate">{error}</span>
                    <button onClick={() => setError(null)} className="ml-1"><FiX className="w-3.5 h-3.5" /></button>
                  </div>
                )}
                {successMsg && !error && (
                  <div className="flex items-center gap-2 text-sm text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-lg border border-emerald-200">
                    <FiCheckCircle className="w-4 h-4 flex-shrink-0" />
                    <span>{successMsg}</span>
                    <button onClick={() => setSuccessMsg(null)} className="ml-1"><FiX className="w-3.5 h-3.5" /></button>
                  </div>
                )}
              </div>
            </div>

            {/* Results Dashboard */}
            <Card className="rounded-xl backdrop-blur-md bg-white/75 border border-white/[0.18] shadow-md">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between flex-wrap gap-3">
                  <CardTitle className="flex items-center gap-2 text-base font-semibold tracking-tight">
                    <FiAward className="w-4 h-4 text-primary" />
                    Rankings
                    {results && Array.isArray(results.candidates) && results.candidates.length > 0 && (
                      <Badge variant="secondary" className="ml-2 rounded-lg text-xs">{processedCandidates.length} of {results.candidates.length}</Badge>
                    )}
                  </CardTitle>

                  {/* Filter Bar - only show when we have results */}
                  {results && Array.isArray(results.candidates) && results.candidates.length > 0 && (
                    <div className="flex items-center gap-3 flex-wrap">
                      {/* Search by name */}
                      <div className="relative">
                        <FiSearch className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                        <Input
                          placeholder="Search name..."
                          value={searchName}
                          onChange={(e) => setSearchName(e.target.value)}
                          className="pl-8 h-8 w-40 text-xs rounded-lg bg-white/60"
                        />
                      </div>

                      {/* Filter by skill */}
                      <Select value={filterSkill} onValueChange={setFilterSkill}>
                        <SelectTrigger className="h-8 w-40 text-xs rounded-lg bg-white/60">
                          <SelectValue placeholder="Filter by skill..." />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All Skills</SelectItem>
                          {allSkills.map(skill => (
                            <SelectItem key={skill} value={skill}>{skill}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>

                      {/* Min score slider */}
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-muted-foreground whitespace-nowrap">Min Score:</span>
                        <Slider
                          value={[minScore]}
                          onValueChange={([v]) => setMinScore(v)}
                          min={0}
                          max={100}
                          step={5}
                          className="w-24"
                        />
                        <span className="text-xs font-semibold text-primary tabular-nums w-8">{minScore}</span>
                      </div>

                      {(searchName || (filterSkill && filterSkill !== 'all') || minScore > 0) && (
                        <Button variant="ghost" size="sm" onClick={() => { setSearchName(''); setFilterSkill(''); setMinScore(0) }} className="h-8 px-2 text-xs rounded-lg">
                          <FiX className="w-3 h-3 mr-1" /> Clear
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              </CardHeader>
              <CardContent>
                {/* Job Summary */}
                {results?.job_summary && (
                  <div className="mb-4 p-3 rounded-xl bg-primary/5 border border-primary/10">
                    <p className="text-xs font-medium text-primary mb-1">Job Summary</p>
                    <div className="text-sm text-muted-foreground leading-relaxed">{renderMarkdown(results.job_summary)}</div>
                  </div>
                )}

                {/* Loading state */}
                {loading && <LoadingSkeleton />}

                {/* Empty state */}
                {!loading && !results && (
                  <div className="py-16 text-center">
                    <div className="w-16 h-16 rounded-2xl bg-muted/50 flex items-center justify-center mx-auto mb-4">
                      <FiUsers className="w-8 h-8 text-muted-foreground" />
                    </div>
                    <h3 className="text-lg font-semibold text-foreground mb-1">No Rankings Yet</h3>
                    <p className="text-sm text-muted-foreground max-w-sm mx-auto leading-relaxed">
                      Configure job requirements on the left, add candidate profiles on the right, then click "Rank Candidates" to see AI-powered rankings.
                    </p>
                  </div>
                )}

                {/* Results table */}
                {!loading && results && Array.isArray(results.candidates) && results.candidates.length > 0 && (
                  <>
                    {processedCandidates.length > 0 ? (
                      <div className="rounded-xl border border-border overflow-hidden">
                        <ResultsTable
                          candidates={processedCandidates}
                          sortField={sortField}
                          sortDir={sortDir}
                          onSort={handleSort}
                          expandedRow={expandedRow}
                          setExpandedRow={setExpandedRow}
                        />
                      </div>
                    ) : (
                      <div className="py-12 text-center">
                        <FiFilter className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
                        <p className="text-sm text-muted-foreground">No candidates match your current filters. Try adjusting the criteria.</p>
                      </div>
                    )}

                    {/* Summary stats */}
                    {processedCandidates.length > 0 && (
                      <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div className="rounded-xl bg-muted/30 p-3 text-center">
                          <p className="text-2xl font-bold text-foreground">{results.total_candidates ?? results.candidates.length}</p>
                          <p className="text-xs text-muted-foreground">Total Candidates</p>
                        </div>
                        <div className="rounded-xl bg-emerald-50 p-3 text-center border border-emerald-100">
                          <p className="text-2xl font-bold text-emerald-700">
                            {processedCandidates.length > 0 ? Math.round(Math.max(...processedCandidates.map(c => typeof c?.overall_score === 'number' ? c.overall_score : 0))) : 0}
                          </p>
                          <p className="text-xs text-emerald-600">Top Score</p>
                        </div>
                        <div className="rounded-xl bg-muted/30 p-3 text-center">
                          <p className="text-2xl font-bold text-foreground">
                            {processedCandidates.length > 0 ? Math.round(processedCandidates.reduce((sum, c) => sum + (typeof c?.overall_score === 'number' ? c.overall_score : 0), 0) / processedCandidates.length) : 0}
                          </p>
                          <p className="text-xs text-muted-foreground">Average Score</p>
                        </div>
                        <div className="rounded-xl bg-muted/30 p-3 text-center">
                          <p className="text-2xl font-bold text-foreground">
                            {processedCandidates.filter(c => (typeof c?.overall_score === 'number' ? c.overall_score : 0) >= 70).length}
                          </p>
                          <p className="text-xs text-muted-foreground">Strong Matches</p>
                        </div>
                      </div>
                    )}
                  </>
                )}

                {/* Results with no candidates (agent returned empty) */}
                {!loading && results && (!Array.isArray(results.candidates) || results.candidates.length === 0) && (
                  <div className="py-12 text-center">
                    <FiAlertCircle className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
                    <p className="text-sm text-muted-foreground">No candidates could be extracted from the response. Try adjusting your input.</p>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Agent Status */}
            <AgentStatusCard activeAgentId={activeAgentId} />
          </main>
        </div>
      </TooltipProvider>
    </ErrorBoundary>
  )
}
