import React, { useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDropzone } from 'react-dropzone';
import { Upload, FileText, CheckCircle, AlertCircle, X } from 'lucide-react';
import toast from 'react-hot-toast';
import axios from 'axios';

const ResumeUploadPage = () => {
  const navigate = useNavigate();
  const [uploadedFile, setUploadedFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [extractedSkills, setExtractedSkills] = useState([]);
  const [processing, setProcessing] = useState(false);

  const [saveToProfile, setSaveToProfile] = useState(true);
  const [inputMethod, setInputMethod] = useState('file'); // 'file' or 'text'
  const [resumeText, setResumeText] = useState('');
  const [targetSkillsText, setTargetSkillsText] = useState('');
  const [matchResult, setMatchResult] = useState(null);
  const [resumeTextForMatching, setResumeTextForMatching] = useState(''); // Raw text from resume for keyword matching
  const [detailedAnalysis, setDetailedAnalysis] = useState(null);
  const [analyzingDetails, setAnalyzingDetails] = useState(false);

  const normalizeSkill = (s) =>
    (s || '')
      .toString()
      .trim()
      .toLowerCase()
      .replace(/\s+/g, ' ');

  const parseSkills = (text) => {
    const raw = (text || '')
      .split(/[\n,]/g)
      .map((s) => normalizeSkill(s))
      .filter(Boolean);
    return Array.from(new Set(raw));
  };

  const computeMatch = (typedSkillsText, extracted, rawResumeText = '') => {
    const typed = parseSkills(typedSkillsText);
    if (typed.length === 0) return null;

    // Normalize raw resume text for searching
    const normalizedResumeText = normalizeSkill(rawResumeText || '');

    const matched = [];
    const missing = [];

    for (const t of typed) {
      // Skip very short keywords (less than 2 chars)
      if (t.length < 2) continue;

      // Search in raw resume text (case-insensitive, word boundary aware)
      const keywordPattern = new RegExp(`\\b${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
      const foundInText = normalizedResumeText && keywordPattern.test(normalizedResumeText);

      // Also check extracted skills as fallback
      const extractedNorm = (extracted || [])
        .map((s) => normalizeSkill(s))
        .filter(Boolean);

      const foundInSkills = extractedNorm.some((e) => {
        if (e === t) return true;
        if (t.length > 2 && e.includes(t)) return true;
        if (e.length > 2 && t.includes(e)) return true;
        return false;
      });

      if (foundInText || foundInSkills) {
        matched.push(t);
      } else {
        missing.push(t);
      }
    }

    const accuracy = typed.length > 0 ? Math.round((matched.length / typed.length) * 100) : 0;

    return { typed, matched, missing, accuracy };
  };

  const onDrop = useCallback((acceptedFiles) => {
    const file = acceptedFiles[0];
    if (file) {
      // Validate file type
      const allowedTypes = ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
      if (!allowedTypes.includes(file.type)) {
        toast.error('Please upload a PDF or DOCX file');
        return;
      }

      // Validate file size (5MB limit)
      if (file.size > 5 * 1024 * 1024) {
        toast.error('File size must be less than 5MB');
        return;
      }

      setUploadedFile(file);
    }
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'application/pdf': ['.pdf'],
      'application/msword': ['.doc'],
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx']
    },
    multiple: false
  });

  const handleTextExtraction = async () => {
    if (!resumeText.trim()) {
      toast.error('Please enter your resume text');
      return;
    }

    setProcessing(true);
    try {
      console.log('🔍 Extracting skills from text...');

      const skillsResponse = await axios.post('/api/ai/extract-skills', {
        text: resumeText.trim(),
        saveToProfile: saveToProfile
      }, {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        }
      });

      let extractedSkills = skillsResponse.data.data.skills || [];
      // Use API's resume_text if available, otherwise use the pasted text
      const resumeTextFromAPI = skillsResponse.data.data.resume_text || resumeText.trim();
      // Drop very short/noisy tokens like "r"
      extractedSkills = extractedSkills.filter((s) => normalizeSkill(s).length > 2);
      console.log('✅ Extracted skills:', extractedSkills);

      setExtractedSkills(extractedSkills);
      setResumeTextForMatching(resumeTextFromAPI);
      setMatchResult(computeMatch(targetSkillsText, extractedSkills, resumeTextFromAPI));
      setDetailedAnalysis(null);

      if (saveToProfile) {
        toast.success('Skills extracted and saved to your profile!', {
          duration: 4000,
          action: {
            label: 'View Skills',
            onClick: () => navigate('/skill-analysis')
          }
        });
      } else {
        toast.success('Skills extracted! These are not saved to your profile.');
      }

    } catch (error) {
      console.error('Text extraction error:', error);
      toast.error(error.response?.data?.message || 'Failed to extract skills');
    } finally {
      setProcessing(false);
    }
  };

  const handleUpload = async () => {
    if (!uploadedFile) return;

    setUploading(true);
    try {
      setProcessing(true);
      const formData = new FormData();
      formData.append('resume', uploadedFile);
      formData.append('saveToProfile', String(saveToProfile));

      // Extract skills directly from file (avoids Cloudinary 401 downloads)
      const skillsResponse = await axios.post('/api/ai/extract-skills-file', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        }
      });

      let extractedSkills = skillsResponse.data.data.skills || [];
      const resumeTextFromAPI = skillsResponse.data.data.resume_text || '';
      // Drop very short/noisy tokens like "r"
      extractedSkills = extractedSkills.filter((s) => normalizeSkill(s).length > 2);
      console.log('🔍 Extracted skills:', extractedSkills);
      console.log('💾 Save to profile:', saveToProfile);

      setExtractedSkills(extractedSkills);
      setResumeTextForMatching(resumeTextFromAPI);
      setMatchResult(computeMatch(targetSkillsText, extractedSkills, resumeTextFromAPI));
      setDetailedAnalysis(null);

      if (saveToProfile) {
        console.log('✅ Skills extracted and saved to profile');
        toast.success('Skills extracted and saved to your profile!', {
          duration: 4000,
          action: {
            label: 'View Skills',
            onClick: () => navigate('/skill-analysis')
          }
        });
      } else {
        console.log('ℹ️ Skills extracted but not saved to profile');
        toast.success('Skills extracted! These are not saved to your profile.');
      }

      if (!resumeTextFromAPI || resumeTextFromAPI.trim().length === 0) {
        toast.error('⚠️ No text found in file! Is this a scanned image?', { duration: 6000 });
        setMatchResult(null);
      }


    } catch (error) {
      console.error('Upload error:', error);
      toast.error(error.response?.data?.message || 'Upload failed');
    } finally {
      setUploading(false);
      setProcessing(false);
    }
  };

  const removeFile = () => {
    setUploadedFile(null);
    setExtractedSkills([]);
    setMatchResult(null);
    setResumeTextForMatching('');
    setDetailedAnalysis(null);
  };

  const formatFileSize = (bytes) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const analyzeProficiency = async () => {
    if (!resumeTextForMatching) {
      toast.error('No resume content to analyze. Please upload or paste a resume first.');
      return;
    }
    if (!targetSkillsText.trim()) {
      toast.error('Please enter target skills to analyze against.');
      return;
    }

    setAnalyzingDetails(true);
    try {
      const response = await axios.post('/api/ai/evaluate-resume', {
        jobRequirements: targetSkillsText.trim(),
        resumeText: resumeTextForMatching
      }, {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        }
      });
      
      setDetailedAnalysis(response.data.data.evaluation);
      toast.success('Detailed analysis complete!');
    } catch (error) {
      console.error('Detailed Analysis Error:', error);
      toast.error(error.response?.data?.message || 'Failed to perform detailed analysis');
    } finally {
      setAnalyzingDetails(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">
            Upload Your Resume
          </h1>
          <p className="text-gray-600">
            Upload your resume to extract skills and get personalized job recommendations
          </p>
        </div>

        {/* Input Method Selection */}
        <div className="card mb-6">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">
            Choose Input Method
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
            <div
              className={`p-4 border-2 rounded-lg cursor-pointer transition-colors ${inputMethod === 'text'
                  ? 'border-primary-500 bg-primary-50'
                  : 'border-gray-200 hover:border-gray-300'
                }`}
              onClick={() => {
                setInputMethod('text');
                setUploadedFile(null);
                setExtractedSkills([]);
                setDetailedAnalysis(null);
              }}
            >
              <h3 className="font-semibold text-gray-900 mb-2">📝 Paste Resume Text</h3>
              <p className="text-sm text-gray-600">
                Copy and paste your resume content for instant skill extraction
              </p>
            </div>
            <div
              className={`p-4 border-2 rounded-lg cursor-pointer transition-colors ${inputMethod === 'file'
                  ? 'border-primary-500 bg-primary-50'
                  : 'border-gray-200 hover:border-gray-300'
                }`}
              onClick={() => {
                setInputMethod('file');
                setResumeText('');
                setExtractedSkills([]);
                setDetailedAnalysis(null);
              }}
            >
              <h3 className="font-semibold text-gray-900 mb-2">📁 Upload File</h3>
              <p className="text-sm text-gray-600">
                Upload your resume file (PDF, DOC, DOCX)
              </p>
            </div>
          </div>
        </div>



        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Input Section */}
          <div className="card">
            <h2 className="text-xl font-semibold text-gray-900 mb-4">
              {inputMethod === 'text' ? 'Paste Resume Text' : 'Upload Resume'}
            </h2>

            {/* Target Skills / Keywords */}
            <div className="mb-5">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Skills / Keywords to Match (comma or new-line separated)
              </label>
              <textarea
                value={targetSkillsText}
                onChange={(e) => {
                  setTargetSkillsText(e.target.value);
                  setDetailedAnalysis(null);
                  if (resumeTextForMatching || (extractedSkills && extractedSkills.length > 0)) {
                    setMatchResult(computeMatch(e.target.value, extractedSkills, resumeTextForMatching));
                  } else {
                    setMatchResult(null);
                  }
                }}
                placeholder="Example: React, Node.js, MongoDB, AWS"
                className="w-full h-20 px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent resize-none"
              />
              <p className="text-xs text-gray-500 mt-2">
                We will search your resume and show a match accuracy % for these keywords.
              </p>
            </div>

            {inputMethod === 'text' ? (
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Resume Content
                  </label>
                  <textarea
                    value={resumeText}
                    onChange={(e) => setResumeText(e.target.value)}
                    placeholder="Copy and paste your resume content here... Include your skills, experience, education, etc."
                    className="w-full h-64 px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent resize-none"
                  />
                  <p className="text-sm text-gray-500 mt-2">
                    Characters: {resumeText.length}
                  </p>
                </div>

                <button
                  onClick={handleTextExtraction}
                  disabled={processing || !resumeText.trim()}
                  className="w-full btn-primary disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {processing ? (
                    <div className="flex items-center justify-center">
                      <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white mr-3"></div>
                      Extracting Skills...
                    </div>
                  ) : (
                    'Extract Skills from Text'
                  )}
                </button>
              </div>
            ) : (
              <>

                {!uploadedFile ? (
                  <div
                    {...getRootProps()}
                    className={`border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors ${isDragActive
                        ? 'border-primary-500 bg-primary-50'
                        : 'border-gray-300 hover:border-primary-400 hover:bg-gray-50'
                      }`}
                  >
                    <input {...getInputProps()} />
                    <Upload className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                    <p className="text-lg font-medium text-gray-900 mb-2">
                      {isDragActive ? 'Drop your resume here' : 'Drag & drop your resume'}
                    </p>
                    <p className="text-gray-600 mb-4">
                      or click to browse files
                    </p>
                    <p className="text-sm text-gray-500">
                      Supports PDF, DOC, and DOCX files up to 5MB
                    </p>
                  </div>
                ) : (
                  <div className="border border-gray-200 rounded-lg p-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center">
                        <FileText className="w-8 h-8 text-primary-600 mr-3" />
                        <div>
                          <p className="font-medium text-gray-900">{uploadedFile.name}</p>
                          <p className="text-sm text-gray-500">{formatFileSize(uploadedFile.size)}</p>
                        </div>
                      </div>
                      <button
                        onClick={removeFile}
                        className="text-gray-400 hover:text-red-500"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>

                    <button
                      onClick={handleUpload}
                      disabled={uploading || processing}
                      className="w-full mt-4 btn-primary disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {uploading ? 'Uploading...' : processing ? 'Processing...' : 'Upload & Extract Skills'}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Skills Extraction Section */}
          <div className="card">
            <h2 className="text-xl font-semibold text-gray-900 mb-4">
              Results
            </h2>

            {matchResult ? (
              <div className="mb-6 p-4 bg-blue-50 rounded-lg border border-blue-100">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-blue-700">Match Accuracy</p>
                    <p className="text-3xl font-bold text-blue-900">{matchResult.accuracy}%</p>
                    <p className="text-xs text-blue-700 mt-1">
                      Matched {matchResult.matched.length}/{matchResult.typed.length} keywords
                    </p>
                  </div>
                  <div className="w-24 text-right">
                    <div className="text-xs text-blue-700">Matched</div>
                    <div className="text-sm font-semibold text-blue-900">{matchResult.matched.length}</div>
                    <div className="text-xs text-blue-700 mt-2">Missing</div>
                    <div className="text-sm font-semibold text-blue-900">{matchResult.missing.length}</div>
                  </div>
                </div>

                <div className="mt-4">
                  <p className="text-sm font-medium text-blue-900 mb-2">Matched Keywords</p>
                  {matchResult.matched.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {matchResult.matched.map((s) => (
                        <span
                          key={s}
                          className="px-3 py-1 bg-green-100 text-green-800 rounded-full text-sm font-medium"
                        >
                          {s}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-blue-700">No keywords matched yet.</p>
                  )}
                </div>

                <div className="mt-4">
                  <p className="text-sm font-medium text-blue-900 mb-2">Missing Keywords</p>
                  {matchResult.missing.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {matchResult.missing.map((s) => (
                        <span
                          key={s}
                          className="px-3 py-1 bg-red-100 text-red-800 rounded-full text-sm font-medium"
                        >
                          {s}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-blue-700">All your keywords were found in the resume.</p>
                  )}
                </div>

                {/* Deep Analysis Details */}
                <div className="mt-6 border-t border-blue-200 pt-4">
                  <h3 className="text-md font-semibold text-blue-900 mb-2">Want a deeper analysis?</h3>
                  <p className="text-sm text-blue-800 mb-4">
                    Our AI can analyze your entire resume (including projects, certificates, and achievements) to determine your true proficiency for each of these skills.
                  </p>
                  
                  <button
                    onClick={analyzeProficiency}
                    disabled={analyzingDetails}
                    className="w-full sm:w-auto px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50 transition-colors"
                  >
                    {analyzingDetails ? (
                      <div className="flex items-center justify-center">
                        <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                        Analyzing Proficiency...
                      </div>
                    ) : (
                      'Get Detailed Skill Proficiency (AI)'
                    )}
                  </button>
                  
                  {detailedAnalysis && (
                    <div className="mt-6 p-4 bg-white rounded-lg border border-blue-100 shadow-sm overflow-x-auto">
                      <h4 className="font-semibold text-gray-900 mb-3 border-b pb-2">AI Proficiency Analysis</h4>
                      <pre className="text-sm text-gray-700 whitespace-pre-wrap font-sans leading-relaxed">
                        {detailedAnalysis}
                      </pre>
                    </div>
                  )}
                </div>
              </div>
            ) : targetSkillsText.trim() ? (
              <div className="mb-6 p-4 bg-yellow-50 rounded-lg border border-yellow-100">
                <p className="text-sm text-yellow-800">
                  Add your resume (upload file or paste text) to calculate match accuracy for your keywords.
                </p>
              </div>
            ) : null}

            {extractedSkills && extractedSkills.length > 0 ? (
              <div>
                <div className="flex items-center mb-4">
                  <CheckCircle className="w-5 h-5 text-green-500 mr-2" />
                  <span className="text-green-700 font-medium">
                    Successfully extracted {extractedSkills.length} skills
                  </span>
                </div>

                <div className="flex flex-wrap gap-2">
                  {extractedSkills && extractedSkills.map((skill, index) => (
                    <span
                      key={index}
                      className="px-3 py-1 bg-primary-100 text-primary-700 rounded-full text-sm font-medium"
                    >
                      {skill}
                    </span>
                  ))}
                </div>

                <div className="mt-6 p-4 bg-green-50 rounded-lg">
                  <h3 className="font-medium text-green-900 mb-2">Next Steps</h3>
                  <ul className="text-sm text-green-700 space-y-1 mb-3">
                    <li>• Skills have been saved to your profile</li>
                    <li>• Job matching algorithm is now active</li>
                    <li>• Check your dashboard for job recommendations</li>
                  </ul>
                  <div className="flex gap-2">
                    <button
                      onClick={() => navigate('/skill-analysis')}
                      className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors text-sm"
                    >
                      View Skill Analysis
                    </button>
                    <button
                      onClick={() => navigate('/dashboard')}
                      className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors text-sm"
                    >
                      Go to Dashboard
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-center py-8">
                <AlertCircle className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                <p className="text-gray-600">
                  Upload a resume to see extracted skills
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Instructions */}
        <div className="mt-8 card">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">
            How it works
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="text-center">
              <div className="w-12 h-12 bg-primary-100 rounded-full flex items-center justify-center mx-auto mb-3">
                <span className="text-primary-600 font-bold">1</span>
              </div>
              <h4 className="font-medium text-gray-900 mb-2">Upload Resume</h4>
              <p className="text-sm text-gray-600">
                Upload your resume in PDF or DOCX format
              </p>
            </div>
            <div className="text-center">
              <div className="w-12 h-12 bg-primary-100 rounded-full flex items-center justify-center mx-auto mb-3">
                <span className="text-primary-600 font-bold">2</span>
              </div>
              <h4 className="font-medium text-gray-900 mb-2">AI Analysis</h4>
              <p className="text-sm text-gray-600">
                Our AI extracts skills and keywords from your resume
              </p>
            </div>
            <div className="text-center">
              <div className="w-12 h-12 bg-primary-100 rounded-full flex items-center justify-center mx-auto mb-3">
                <span className="text-primary-600 font-bold">3</span>
              </div>
              <h4 className="font-medium text-gray-900 mb-2">Get Matches</h4>
              <p className="text-sm text-gray-600">
                Receive personalized job recommendations
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ResumeUploadPage;
