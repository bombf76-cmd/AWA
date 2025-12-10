import React, { useEffect, useRef } from 'react';

interface VisualizerProps {
  isActive: boolean;
  stream?: MediaStream | null;
  color?: string;
}

export const Visualizer: React.FC<VisualizerProps> = ({ isActive, stream, color = '#2563eb' }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationRef = useRef<number>();
  const analyserRef = useRef<AnalyserNode | null>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);

  useEffect(() => {
    if (isActive && stream) {
      // Real visualization from stream
      if (!contextRef.current) {
        contextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      }
      
      const ctx = contextRef.current;
      if (ctx.state === 'suspended') {
        ctx.resume();
      }

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyserRef.current = analyser;

      const source = ctx.createMediaStreamSource(stream);
      source.connect(analyser);
      sourceRef.current = source;

    } else {
      // Cleanup audio nodes if stream stops
      if (sourceRef.current) {
        sourceRef.current.disconnect();
        sourceRef.current = null;
      }
    }

    return () => {
      if (sourceRef.current) sourceRef.current.disconnect();
    };
  }, [isActive, stream]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const draw = () => {
      const width = canvas.width;
      const height = canvas.height;
      
      ctx.clearRect(0, 0, width, height);

      if (isActive) {
        if (analyserRef.current && stream) {
          // Real Data
          const bufferLength = analyserRef.current.frequencyBinCount;
          const dataArray = new Uint8Array(bufferLength);
          analyserRef.current.getByteFrequencyData(dataArray);

          const barWidth = (width / bufferLength) * 2.5;
          let barHeight;
          let x = 0;

          for (let i = 0; i < bufferLength; i++) {
            barHeight = (dataArray[i] / 255) * height;

            ctx.fillStyle = color;
            ctx.fillRect(x, height - barHeight, barWidth, barHeight);

            x += barWidth + 1;
          }
        } else {
          // Simulated visualization (fallback if no stream but isPlaying)
          const bars = 50;
          const barWidth = width / bars;
          
          for (let i = 0; i < bars; i++) {
            // Generate random height based on sine wave and noise
            const time = Date.now() / 100;
            const heightFactor = Math.abs(Math.sin(time + i * 0.2)) * 0.7 + Math.random() * 0.3;
            const barHeight = heightFactor * height * 0.8;

            ctx.fillStyle = color;
            ctx.globalAlpha = 0.8;
            ctx.fillRect(i * barWidth, (height - barHeight) / 2, barWidth - 2, barHeight);
            ctx.globalAlpha = 1.0;
          }
        }
      } else {
        // Idle Line
        ctx.beginPath();
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 2;
        ctx.moveTo(0, height / 2);
        ctx.lineTo(width, height / 2);
        ctx.stroke();
      }

      animationRef.current = requestAnimationFrame(draw);
    };

    draw();

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, [isActive, stream, color]);

  return (
    <canvas 
      ref={canvasRef} 
      width={600} 
      height={100} 
      className="w-full h-24 rounded-lg bg-black/5 dark:bg-black/20 backdrop-blur-sm border border-slate-200 dark:border-slate-700"
    />
  );
};
