// Turns any portrait photo into profile/avatar.png (macOS only, run by hand):
//
//   swift profile/make-avatar.swift <photo> [zoom]
//
// 1. finds the largest face, 2. cuts the person out of the background,
// 3. crops a square around the head, 4. writes a 480x480 PNG with a transparent
// background. The pixels are redrawn, so no EXIF or GPS data survives.
// zoom: crop size in face heights (default 1.8; smaller = closer).
import AppKit
import CoreImage
import Vision

func die(_ s: String) -> Never { FileHandle.standardError.write((s + "\n").data(using: .utf8)!); exit(1) }

let args = CommandLine.arguments
guard args.count >= 2 else { die("Usage: swift profile/make-avatar.swift <photo> [zoom]") }
let zoom = args.count > 2 ? (Double(args[2]) ?? 1.8) : 1.8
let out = URL(fileURLWithPath: #filePath).deletingLastPathComponent().appendingPathComponent("avatar.png")

guard let image = CIImage(contentsOf: URL(fileURLWithPath: args[1]), options: [.applyOrientationProperty: true]) else { die("Cannot read \(args[1])") }
let W = image.extent.width, H = image.extent.height

let faces = VNDetectFaceRectanglesRequest()
let person = VNGeneratePersonSegmentationRequest()
person.qualityLevel = .accurate
person.outputPixelFormat = kCVPixelFormatType_OneComponent8
do { try VNImageRequestHandler(ciImage: image).perform([faces, person]) } catch { die("Vision failed: \(error)") }
guard let face = faces.results?.max(by: { $0.boundingBox.height < $1.boundingBox.height }) else { die("No face found") }
guard let maskBuffer = person.results?.first?.pixelBuffer else { die("No person found") }

var mask = CIImage(cvPixelBuffer: maskBuffer)
mask = mask.transformed(by: CGAffineTransform(scaleX: W / mask.extent.width, y: H / mask.extent.height))
let cut = image.applyingFilter("CIBlendWithMask", parameters: [
  kCIInputBackgroundImageKey: CIImage(color: .clear).cropped(to: image.extent),
  kCIInputMaskImageKey: mask,
])

// Square around the head. The face box runs from the brows to the chin, so shift up for the hair.
let b = face.boundingBox
let faceH = b.height * H
let side = min(faceH * zoom, W, H)
let cx = b.midX * W
let cy = b.midY * H + faceH * 0.14
let x = min(max(0, cx - side / 2), W - side)
let y = min(max(0, cy - side / 2), H - side)

let k = 480 / side
let final = cut
  .transformed(by: CGAffineTransform(translationX: -x, y: -y))
  .transformed(by: CGAffineTransform(scaleX: k, y: k))
let ctx = CIContext()
let rect = CGRect(x: 0, y: 0, width: 480, height: 480)
guard let cg = ctx.createCGImage(final, from: rect, format: .RGBA8, colorSpace: CGColorSpace(name: CGColorSpace.sRGB)!) else { die("Render failed") }
guard let png = NSBitmapImageRep(cgImage: cg).representation(using: .png, properties: [:]) else { die("PNG failed") }
try png.write(to: out)
print("wrote \(out.path) (crop \(Int(side))px of \(Int(W))x\(Int(H)))")
