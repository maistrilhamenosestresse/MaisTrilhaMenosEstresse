/* Mais Trilha Menos Estresse — Idealização e desenvolvimento principal: Wellington Ferreira de Oliveira. */

"use client";

import { useEffect, useRef, type MutableRefObject } from "react";
import Webcam from "react-webcam";

export type FaceCameraHandle = {
  getScreenshot: () => string | null;
};

type FaceCameraProps = {
  cameraRef: MutableRefObject<FaceCameraHandle | null>;
  onReady: () => void;
  onError: () => void;
};

export function FaceCamera({ cameraRef, onReady, onError }: FaceCameraProps) {
  const webcam = useRef<Webcam>(null);

  useEffect(() => () => {
    cameraRef.current = null;
  }, [cameraRef]);

  return (
    <Webcam
      audio={false}
      ref={webcam}
      screenshotFormat="image/jpeg"
      screenshotQuality={0.92}
      videoConstraints={{ facingMode: "user", width: 960, height: 1200 }}
      onUserMedia={() => {
        cameraRef.current = webcam.current;
        onReady();
      }}
      onUserMediaError={onError}
      className="h-full w-full object-cover"
    />
  );
}
