// Turns the demo frames into an MP4 (H.264) and a looping GIF, with macOS's own encoders.
// Usage: encode <frame folder with frames.json> <out.mp4> <out.gif> <gif width>
// frames.json is [{ "file": "f0000.png", "ms": 120 }, …]: each frame and how long it shows.
import AVFoundation
import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers

struct Frame: Decodable { let file: String; let ms: Int }

let args = CommandLine.arguments
guard args.count == 5, let gifWidth = Int(args[4]) else {
  print("usage: encode <frame folder> <out.mp4> <out.gif> <gif width>")
  exit(2)
}
let dir = URL(fileURLWithPath: args[1])
let mp4URL = URL(fileURLWithPath: args[2])
let gifURL = URL(fileURLWithPath: args[3])
let frames = try JSONDecoder().decode([Frame].self, from: Data(contentsOf: dir.appendingPathComponent("frames.json")))
let sRGB = CGColorSpace(name: CGColorSpace.sRGB)!

func load(_ name: String) -> CGImage {
  let src = CGImageSourceCreateWithURL(dir.appendingPathComponent(name) as CFURL, nil)!
  return CGImageSourceCreateImageAtIndex(src, 0, nil)!
}

// ---- MP4, 30 frames a second ----
let first = load(frames[0].file)
let width = first.width & ~1, height = first.height & ~1
try? FileManager.default.removeItem(at: mp4URL)
let writer = try AVAssetWriter(outputURL: mp4URL, fileType: .mp4)
let input = AVAssetWriterInput(mediaType: .video, outputSettings: [
  AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: width, AVVideoHeightKey: height,
  AVVideoCompressionPropertiesKey: [AVVideoAverageBitRateKey: 1_200_000, AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel],
])
input.expectsMediaDataInRealTime = false
let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: input, sourcePixelBufferAttributes: [
  kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32ARGB,
  kCVPixelBufferWidthKey as String: width, kCVPixelBufferHeightKey as String: height,
])
writer.add(input)
writer.startWriting()
writer.startSession(atSourceTime: .zero)
let fps: Int32 = 30
var index: Int64 = 0
for f in frames {
  var buffer: CVPixelBuffer?
  CVPixelBufferPoolCreatePixelBuffer(nil, adaptor.pixelBufferPool!, &buffer)
  let pb = buffer!
  CVPixelBufferLockBaseAddress(pb, [])
  let ctx = CGContext(data: CVPixelBufferGetBaseAddress(pb), width: width, height: height, bitsPerComponent: 8,
                      bytesPerRow: CVPixelBufferGetBytesPerRow(pb), space: sRGB,
                      bitmapInfo: CGImageAlphaInfo.noneSkipFirst.rawValue)!
  ctx.draw(load(f.file), in: CGRect(x: 0, y: 0, width: width, height: height))
  CVPixelBufferUnlockBaseAddress(pb, [])
  let count = max(1, Int64((Double(f.ms) / 1000 * Double(fps)).rounded()))
  for _ in 0..<count {
    while !input.isReadyForMoreMediaData { Thread.sleep(forTimeInterval: 0.002) }
    adaptor.append(pb, withPresentationTime: CMTime(value: index, timescale: fps))
    index += 1
  }
}
input.markAsFinished()
let done = DispatchSemaphore(value: 0)
writer.finishWriting { done.signal() }
done.wait()
guard writer.status == .completed else { print("MP4 failed: \(String(describing: writer.error))"); exit(1) }

// ---- GIF, scaled down, each frame shown for its own time ----
let gifHeight = Int((Double(first.height) * Double(gifWidth) / Double(first.width)).rounded())
let gif = CGImageDestinationCreateWithURL(gifURL as CFURL, UTType.gif.identifier as CFString, frames.count, nil)!
CGImageDestinationSetProperties(gif, [kCGImagePropertyGIFDictionary: [kCGImagePropertyGIFLoopCount: 0]] as CFDictionary)
for f in frames {
  let ctx = CGContext(data: nil, width: gifWidth, height: gifHeight, bitsPerComponent: 8, bytesPerRow: 0, space: sRGB,
                      bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
  ctx.interpolationQuality = .high
  ctx.draw(load(f.file), in: CGRect(x: 0, y: 0, width: gifWidth, height: gifHeight))
  let delay = Double(f.ms) / 1000
  CGImageDestinationAddImage(gif, ctx.makeImage()!, [kCGImagePropertyGIFDictionary: [
    kCGImagePropertyGIFDelayTime: delay, kCGImagePropertyGIFUnclampedDelayTime: delay,
  ]] as CFDictionary)
}
guard CGImageDestinationFinalize(gif) else { print("GIF failed"); exit(1) }
print("wrote \(mp4URL.lastPathComponent) (\(width)x\(height)) and \(gifURL.lastPathComponent) (\(gifWidth)x\(gifHeight))")
