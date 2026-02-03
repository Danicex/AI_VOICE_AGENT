'use client';

import React, { useRef, useState, useEffect } from 'react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Send, Volume2, VolumeX } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function AIAgent() {
  const [isOpen, setIsOpen] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [messages, setMessages] = useState([]);
  const [status, setStatus] = useState('idle');

  const mediaRecorderRef = useRef(null);
  const audioContextRef = useRef(null);
  const analyserRef = useRef(null);
  const audioChunksRef = useRef([]);
  const messagesEndRef = useRef(null);
  const silenceTimerRef = useRef(null);
  const streamRef = useRef(null);
  const animationFrameRef = useRef(null);
  
  // Configuration
  const SILENCE_THRESHOLD = 25; // Adjust this based on testing
  const SILENCE_DURATION = 2000; // Stop after 2 seconds of silence
  const SPEECH_THRESHOLD = 30; // Volume level to consider as speech
  const DEBOUNCE_TIME = 300; // Debounce to prevent rapid start/stop

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Start automatic listening when chat opens
  useEffect(() => {
    if (isOpen) {
      startAutomaticListening();
    } else {
      stopAllAudio();
    }

    return () => {
      stopAllAudio();
    };
  }, [isOpen]);

  const stopAllAudio = () => {
    // Clear all timers and animation frames
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    
    // Stop media recorder
    if (mediaRecorderRef.current && (isRecording || mediaRecorderRef.current.state === 'recording')) {
      mediaRecorderRef.current.stop();
    }
    
    // Stop all tracks
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => {
        track.stop();
        track.enabled = false;
      });
      streamRef.current = null;
    }
    
    // Close audio context
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      audioContextRef.current.close();
      audioContextRef.current = null;
    }
    
    setIsRecording(false);
    setIsListening(false);
    setStatus('idle');
  };

  const startAutomaticListening = async () => {
    try {
      setStatus('starting');
      
      // Get audio stream with optimal settings
      const stream = await navigator.mediaDevices.getUserMedia({ 
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1
        } 
      });
      
      streamRef.current = stream;
      
      // Set up Web Audio API for analysis
      const audioContext = new (window.AudioContext || window.webkitAudioContext)();
      audioContextRef.current = audioContext;
      
      const source = audioContext.createMediaStreamSource(stream);
      const analyser = audioContext.createAnalyser();
      
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.8;
      const bufferLength = analyser.frequencyBinCount;
      const dataArray = new Uint8Array(bufferLength);
      
      source.connect(analyser);
      analyserRef.current = analyser;
      
      setIsListening(true);
      setStatus('listening');
      
      // Start monitoring for speech
      const monitorSpeech = () => {
        if (!analyserRef.current || !audioContextRef.current) return;
        
        analyserRef.current.getByteFrequencyData(dataArray);
        
        // Calculate RMS (Root Mean Square) volume for better accuracy
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) {
          sum += dataArray[i] * dataArray[i];
        }
        const rms = Math.sqrt(sum / dataArray.length);
        const normalizedVolume = Math.min(rms, 100);
        
        // Check if speech is detected
        if (normalizedVolume > SPEECH_THRESHOLD) {
          // Speech detected
          if (!isRecording) {
            console.log('Speech detected, starting recording');
            startRecording();
          }
          
          // Reset silence timer
          if (silenceTimerRef.current) {
            clearTimeout(silenceTimerRef.current);
          }
          
          // Set timer to stop recording after silence
          silenceTimerRef.current = setTimeout(() => {
            console.log('Silence detected, stopping recording');
            stopRecordingAndSend();
          }, SILENCE_DURATION);
        }
        
        // Continue monitoring if still listening
        if (isListening && audioContextRef.current.state === 'running') {
          animationFrameRef.current = requestAnimationFrame(monitorSpeech);
        }
      };
      
      monitorSpeech();
      
    } catch (error) {
      console.error('Error starting automatic listening:', error);
      setStatus('error');
      setIsListening(false);
    }
  };

  const startRecording = async () => {
    try {
      if (!streamRef.current || isRecording) return;
      
      // Reset audio chunks
      audioChunksRef.current = [];
      
      // Create MediaRecorder with WebM for better compatibility
      const options = { mimeType: 'audio/webm;codecs=opus' };
      
      // Check if the mimeType is supported
      if (!MediaRecorder.isTypeSupported(options.mimeType)) {
        // Fallback to default
        mediaRecorderRef.current = new MediaRecorder(streamRef.current);
      } else {
        mediaRecorderRef.current = new MediaRecorder(streamRef.current, options);
      }
      
      mediaRecorderRef.current.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorderRef.current.onstop = sendAudio;
      
      // Start recording with small timeslice for better real-time experience
      mediaRecorderRef.current.start(250);
      setIsRecording(true);
      setStatus('recording');
      
      console.log('Recording started');
      
    } catch (error) {
      console.error('Error starting recording:', error);
      setIsRecording(false);
      setStatus('error');
    }
  };

  const stopRecordingAndSend = () => {
    if (mediaRecorderRef.current && (isRecording || mediaRecorderRef.current.state === 'recording')) {
      console.log('Stopping recording...');
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      
      // Clear silence timer
      if (silenceTimerRef.current) {
        clearTimeout(silenceTimerRef.current);
        silenceTimerRef.current = null;
      }
    } else {
      // If no recording was actually made, just reset to listening
      setIsRecording(false);
      setStatus('listening');
    }
  };

  const sendAudio = async () => {
    if (audioChunksRef.current.length === 0) {
      console.log('No audio data to send');
      setStatus('listening');
      return;
    }

    setStatus('processing');
    setIsLoading(true);
    
    try {
      const audioBlob = new Blob(audioChunksRef.current, {
        type: 'audio/webm',
      });

      // For debugging: you can log the audio size
      console.log(`Audio size: ${audioBlob.size} bytes`);

      const formData = new FormData();
      formData.append('file', audioBlob, 'recording.webm');

      setMessages((prev) => [
        ...prev,
        { role: 'user', content: '🎤 Voice message' },
      ]);

      const response = await fetch('http://localhost:8000/upload-audio', {
        method: 'POST',
        body: formData,
      });

      if (response.ok) {
        const data = await response.json();

        if (data.response) {
          setMessages((prev) => [
            ...prev,
            { role: 'agent', content: data.response },
          ]);
        }
      } else {
        throw new Error('Failed to upload audio');
      }
      
    } catch (error) {
      console.error('Error sending audio:', error);
      setMessages((prev) => [
        ...prev,
        {
          role: 'agent',
          content: 'Sorry, I had trouble processing your audio. Please try again.',
        },
      ]);
    } finally {
      // Reset chunks
      audioChunksRef.current = [];
      setIsLoading(false);
      
      // Restart listening after processing
      if (isOpen) {
        setStatus('listening');
      }
    }
  };

  const getStatusMessage = () => {
    switch (status) {
      case 'starting': return 'Initializing microphone...';
      case 'listening': return '🎤 Listening for speech...';
      case 'recording': return '🎙️ Recording... (Speak now)';
      case 'processing': return '⏳ Processing audio...';
      case 'error': return '⚠️ Microphone error';
      default: return 'Ready to listen';
    }
  };

  const getStatusIcon = () => {
    switch (status) {
      case 'listening':
        return <VolumeX className="w-4 h-4 mr-2 animate-pulse" />;
      case 'recording':
        return <Volume2 className="w-4 h-4 mr-2 animate-pulse text-red-500" />;
      default:
        return <Volume2 className="w-4 h-4 mr-2" />;
    }
  };

  return (
    <div className="fixed bottom-4 right-4 z-50">
      {isOpen && (
        <Card className="w-96 h-96 flex flex-col shadow-lg border border-border">
          <CardHeader className="border-b border-border">
            <CardTitle className="text-lg">AI Voice Agent</CardTitle>
            <CardDescription>
              Speak naturally - I'll listen and respond
            </CardDescription>
          </CardHeader>

          <CardContent className="flex-1 overflow-y-auto p-4 space-y-3">
            <div className="mb-4 p-3 bg-muted rounded-lg">
              <div className="flex items-center text-sm">
                {getStatusIcon()}
                <span className="font-medium">{getStatusMessage()}</span>
              </div>
              {status === 'recording' && (
                <div className="mt-2 flex items-center space-x-2">
                  <div className="flex-1 h-2 bg-gray-200 rounded-full overflow-hidden">
                    <div className="h-full bg-red-500 animate-pulse rounded-full" style={{ width: '70%' }} />
                  </div>
                  <span className="text-xs text-muted-foreground">Recording...</span>
                </div>
              )}
            </div>

            {messages.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-48 text-center text-muted-foreground">
                <Volume2 className="w-12 h-12 mb-3 opacity-50" />
                <p className="font-medium mb-1">Voice Assistant Ready</p>
                <p className="text-sm">Just speak naturally when you see "Recording..."</p>
                <p className="text-xs mt-2">I'll automatically stop when you pause</p>
              </div>
            ) : (
              messages.map((msg, idx) => (
                <div
                  key={idx}
                  className={`flex ${
                    msg.role === 'user' ? 'justify-end' : 'justify-start'
                  }`}
                >
                  <div
                    className={`max-w-xs px-3 py-2 rounded-lg ${
                      msg.role === 'user'
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-muted text-muted-foreground'
                    }`}
                  >
                    {msg.content}
                  </div>
                </div>
              ))
            )}

            {isLoading && (
              <div className="flex justify-start">
                <div className="bg-muted text-muted-foreground px-3 py-2 rounded-lg">
                  <div className="flex space-x-2">
                    <div className="w-2 h-2 bg-current rounded-full animate-bounce" />
                    <div
                      className="w-2 h-2 bg-current rounded-full animate-bounce"
                      style={{ animationDelay: '0.1s' }}
                    />
                    <div
                      className="w-2 h-2 bg-current rounded-full animate-bounce"
                      style={{ animationDelay: '0.2s' }}
                    />
                  </div>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </CardContent>

          <div className="border-t border-border p-3">
            <div className="flex items-center justify-between text-sm text-muted-foreground mb-2">
              <span>Status: {status}</span>
              <span className={`px-2 py-1 rounded text-xs ${
                status === 'recording' ? 'bg-red-100 text-red-800' :
                status === 'listening' ? 'bg-blue-100 text-blue-800' :
                'bg-gray-100'
              }`}>
                {status.toUpperCase()}
              </span>
            </div>
            
            <div className="text-xs text-center text-muted-foreground mt-2">
              {status === 'listening' && 'Speak to start recording'}
              {status === 'recording' && 'Keep speaking... I\'ll stop when you pause'}
              {status === 'processing' && 'Processing your voice message...'}
            </div>
          </div>
        </Card>
      )}

      <Button
        onClick={() => setIsOpen(!isOpen)}
        size="lg"
        className="rounded-full w-14 h-14 shadow-lg transition-all"
        variant={isOpen ? "destructive" : "default"}
      >
        <Send className="w-5 h-5" />
      </Button>
    </div>
  );
}