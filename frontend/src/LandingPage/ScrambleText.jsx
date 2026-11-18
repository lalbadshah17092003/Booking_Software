// ScrambleText.jsx
import React, { useEffect, useState, useRef } from 'react';

const characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*()_+-=<>?';

const ScrambleText = ({
  text,
  scrambleSpeed = 50,     // ms per letter change
  scrambleDuration = 800, // total time to scramble (ms)
  onComplete = null,
  className = '',
  hover = false,          // if true, re-scramble on hover
}) => {
  const [displayText, setDisplayText] = useState(text);
  const [isScrambling, setIsScrambling] = useState(false);
  const intervalRef = useRef(null);
  const timeoutRef = useRef(null);
  const isMounted = useRef(true);

  // Cleanup function
  const cleanup = () => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
  };
                                                                                                                                                                            
  const startScramble = () => {
    if (isScrambling) return;
    setIsScrambling(true);
    cleanup();

    const originalText = text;
    const length = originalText.length;
    let iteration = 0;
    const maxIterations = Math.floor(scrambleDuration / scrambleSpeed);

    intervalRef.current = setInterval(() => {
      if (!isMounted.current) {
        cleanup();
        return;
      }
      // Build scrambled string
      let scrambled = '';
      for (let i = 0; i < length; i++) {
        if (i < iteration) {
          scrambled += originalText[i];
        } else {
          scrambled += characters[Math.floor(Math.random() * characters.length)];
        }
      }
      setDisplayText(scrambled);
      iteration++;

      if (iteration > maxIterations || iteration > length) {
        // Done: show final text
        setDisplayText(originalText);
        cleanup();
        setIsScrambling(false);
        if (onComplete) onComplete();
      }
    }, scrambleSpeed);
  };

  useEffect(() => {
    isMounted.current = true;
    startScramble();

    return () => {
      isMounted.current = false;
      cleanup();
    };
    // eslint-disable-next-line
  }, []);

  // Re-scramble on hover if enabled
  const handleMouseEnter = () => {
    if (hover && !isScrambling) {
      startScramble();
    }
  };

  return (
    <span
      className={className}
      onMouseEnter={handleMouseEnter}
      style={{ display: 'inline-block' }}
    >
      {displayText}
    </span>
  );
};

export default ScrambleText;