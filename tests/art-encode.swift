// macOS offline capture: swift tests/art-encode.swift <frames> <output.mp4> [fps]
// 0000.jpg, 0001.jpg, ... and optional audio.wav (PCM16, stereo, 48 kHz).
import AVFoundation
import ImageIO

struct Failure: Error, CustomStringConvertible {
    let description: String
    init(_ text: String) { description = text }
}

func image(_ url: URL) throws -> CGImage {
    guard let src = CGImageSourceCreateWithURL(url as CFURL, nil),
          let cg = CGImageSourceCreateImageAtIndex(src, 0, nil)
    else { throw Failure("Cannot decode \(url.lastPathComponent)") }
    return cg
}

// Quartz draws straight into the writer's BGRA pool. Do not apply a UIKit
// vertical flip: these are already upright JPEGs captured in the browser.
func pixels(_ url: URL, _ pool: CVPixelBufferPool) throws -> CVPixelBuffer {
    let frame = try image(url)
    var result: CVPixelBuffer?
    guard CVPixelBufferPoolCreatePixelBuffer(nil, pool, &result) == kCVReturnSuccess,
          let buffer = result, CVPixelBufferLockBaseAddress(buffer, []) == kCVReturnSuccess
    else { throw Failure("Could not allocate video frame") }
    defer { CVPixelBufferUnlockBaseAddress(buffer, []) }
    let w = CVPixelBufferGetWidth(buffer), h = CVPixelBufferGetHeight(buffer)
    guard frame.width == w, frame.height == h else {
        throw Failure("\(url.lastPathComponent) must be \(w)x\(h)")
    }
    guard let context = CGContext(data: CVPixelBufferGetBaseAddress(buffer), width: w, height: h,
        bitsPerComponent: 8, bytesPerRow: CVPixelBufferGetBytesPerRow(buffer),
        space: CGColorSpace(name: CGColorSpace.sRGB)!,
        bitmapInfo: CGBitmapInfo.byteOrder32Little.rawValue | CGImageAlphaInfo.noneSkipFirst.rawValue)
    else { throw Failure("Could not create bitmap context") }
    context.draw(frame, in: CGRect(x: 0, y: 0, width: w, height: h))
    return buffer
}

struct Soundtrack {
    let reader: AVAssetReader
    let source: AVAssetReaderTrackOutput
    let input: AVAssetWriterInput

    init(_ url: URL, duration: CMTime) async throws {
        let asset = AVURLAsset(url: url)
        guard let track = try await asset.loadTracks(withMediaType: .audio).first,
              let format = try await track.load(.formatDescriptions).first,
              let pcm = CMAudioFormatDescriptionGetStreamBasicDescription(format)?.pointee,
              pcm.mFormatID == kAudioFormatLinearPCM, pcm.mSampleRate == 48000,
              pcm.mChannelsPerFrame == 2, pcm.mBitsPerChannel == 16
        else { throw Failure("audio.wav must be stereo PCM16 at 48000 Hz") }
        reader = try AVAssetReader(asset: asset)
        reader.timeRange = CMTimeRange(start: .zero, duration: duration)
        source = AVAssetReaderTrackOutput(track: track, outputSettings: nil)
        guard reader.canAdd(source) else { throw Failure("Cannot read WAV track") }
        reader.add(source)
        input = AVAssetWriterInput(mediaType: .audio, outputSettings: [
            AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: 48000,
            AVNumberOfChannelsKey: 2, AVEncoderBitRateKey: 192000
        ], sourceFormatHint: format)
    }
}

func encode() async throws {
    let args = CommandLine.arguments, files = FileManager.default
    guard (3...4).contains(args.count), let fps = Int(args.count == 4 ? args[3] : "30"),
          (1...240).contains(fps), args[2].lowercased().hasSuffix(".mp4")
    else { throw Failure("Usage: swift tests/art-encode.swift <frames> <output.mp4> [fps]") }
    let folder = URL(fileURLWithPath: args[1], isDirectory: true)
    let output = URL(fileURLWithPath: args[2]), dir = output.deletingLastPathComponent()
    let names = try files.contentsOfDirectory(atPath: folder.path).filter {
        $0.range(of: #"^[0-9]{4,}\.jpg$"#, options: .regularExpression) != nil
    }
    let count = names.count, present = Set(names)
    func frame(_ i: Int) -> URL { folder.appendingPathComponent(String(format: "%04d.jpg", i)) }
    guard count > 0 else { throw Failure("No frames starting at 0000.jpg") }
    for i in 0..<count where !present.contains(frame(i).lastPathComponent) {
        throw Failure("Missing frame \(frame(i).lastPathComponent)")
    }
    let first = try image(frame(0)), w = first.width, h = first.height
    guard w % 2 == 0, h % 2 == 0 else { throw Failure("H.264 needs even frame dimensions") }
    func time(_ i: Int) -> CMTime { CMTime(value: Int64(i), timescale: Int32(fps)) }
    let wav = folder.appendingPathComponent("audio.wav")
    let audio = files.fileExists(atPath: wav.path) ? try await Soundtrack(wav, duration: time(count)) : nil

    // Publish only a finalized file. A bad JPEG must leave the previous render intact.
    try files.createDirectory(at: dir, withIntermediateDirectories: true)
    let tmp = dir.appendingPathComponent(".\(UUID().uuidString).mp4")
    defer { try? files.removeItem(at: tmp) }
    let writer = try AVAssetWriter(outputURL: tmp, fileType: .mp4)
    writer.shouldOptimizeForNetworkUse = true
    writer.movieTimeScale = 48000
    let video = AVAssetWriterInput(mediaType: .video, outputSettings: [
        AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: w, AVVideoHeightKey: h,
        AVVideoCompressionPropertiesKey: [
            AVVideoAverageBitRateKey: max(2_000_000, min(60_000_000, w*h*fps*28/100)),
            AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel,
            AVVideoMaxKeyFrameIntervalKey: 2*fps, AVVideoExpectedSourceFrameRateKey: fps
        ],
        AVVideoColorPropertiesKey: [
            AVVideoColorPrimariesKey: AVVideoColorPrimaries_ITU_R_709_2,
            AVVideoTransferFunctionKey: AVVideoTransferFunction_ITU_R_709_2,
            AVVideoYCbCrMatrixKey: AVVideoYCbCrMatrix_ITU_R_709_2
        ]
    ])
    video.mediaTimeScale = Int32(fps*1000)
    let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: video, sourcePixelBufferAttributes: [
        kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
        kCVPixelBufferWidthKey as String: w, kCVPixelBufferHeightKey as String: h,
        kCVPixelBufferCGImageCompatibilityKey as String: true,
        kCVPixelBufferCGBitmapContextCompatibilityKey as String: true
    ])
    guard writer.canAdd(video) else { throw Failure("Cannot encode H.264") }
    writer.add(video)
    if let audio {
        guard writer.canAdd(audio.input) else { throw Failure("Cannot encode AAC") }
        writer.add(audio.input)
        guard audio.reader.startReading() else { throw audio.reader.error ?? Failure("WAV reader failed") }
    }
    guard writer.startWriting() else { throw writer.error ?? Failure("Could not start MP4") }
    defer { if writer.status == .writing { writer.cancelWriting() } }
    writer.startSession(atSourceTime: .zero)
    guard let pool = adaptor.pixelBufferPool else { throw Failure("Missing pixel buffer pool") }

    // Feed both tracks under encoder backpressure; sending the entire video
    // before audio can block as soon as the muxer's interleave queue fills.
    var i = 0, soundDone = audio == nil, lastWrite = ProcessInfo.processInfo.systemUptime
    while i < count || !soundDone {
        guard writer.status == .writing else { throw writer.error ?? Failure("MP4 writer stopped") }
        var advanced = false
        if i < count, video.isReadyForMoreMediaData {
            try autoreleasepool {
                let buffer = try pixels(frame(i), pool)
                guard adaptor.append(buffer, withPresentationTime: time(i))
                else { throw writer.error ?? Failure("Failed at frame \(i)") }
            }
            i += 1
            if i == count { video.markAsFinished() }
            advanced = true
        }
        if let audio, !soundDone, audio.input.isReadyForMoreMediaData {
            if let sample = audio.source.copyNextSampleBuffer() {
                guard audio.input.append(sample) else { throw writer.error ?? Failure("AAC encode failed") }
            } else {
                guard audio.reader.status == .completed else { throw audio.reader.error ?? Failure("WAV read failed") }
                audio.input.markAsFinished()
                soundDone = true
            }
            advanced = true
        }
        if advanced { lastWrite = ProcessInfo.processInfo.systemUptime }
        else {
            guard ProcessInfo.processInfo.systemUptime - lastWrite < 60 else { throw Failure("MP4 writer stalled") }
            try await Task.sleep(nanoseconds: 1_000_000)
        }
    }
    writer.endSession(atSourceTime: time(count))
    await writer.finishWriting()
    guard writer.status == .completed else { throw writer.error ?? Failure("Could not finalize MP4") }
    guard rename(tmp.path, output.path) == 0 else { throw Failure("Could not publish \(output.path)") }
    print("\(output.lastPathComponent)  \(w)x\(h)  \(count) frames at \(fps) fps  H.264 \(audio == nil ? "silent" : "+ AAC")")
}

do {
    try await encode()
} catch {
    FileHandle.standardError.write(Data("art-encode: \(error)\n".utf8))
    exit(1)
}
