import AppKit

let width = 512
let bitmap = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: width, pixelsHigh: width,
  bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false,
  colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: bitmap)
func rgb(_ n: Int) -> NSColor {
    return NSColor(srgbRed: CGFloat(n >> 16) / 255, green: CGFloat((n >> 8) & 255) / 255,
                   blue: CGFloat(n & 255) / 255, alpha: 1)
}
func rect(_ x: Int,_ y: Int,_ w: Int,_ h: Int,_ r: CGFloat) -> NSBezierPath {
    return NSBezierPath(roundedRect: NSRect(x:x,y:y,width:w,height:h),xRadius:r,yRadius:r)
}
func fill(_ path: NSBezierPath,_ hex: Int) {
    rgb(hex).setFill()
    path.fill()
}
let bg = rect(12,12,488,488,110)
NSGradient(starting:rgb(0x102338), ending:rgb(0x1C4351))!.draw(in:bg,angle:55)
fill(rect(164,205,272,205,44),0x66E5C3)
fill(rect(116,164,293,222,58),0x142F43)
let front = rect(75,131,300,222,49)
let tail = NSBezierPath()
tail.move(to:NSPoint(x:129,y:154))
tail.line(to:NSPoint(x:129,y:80))
tail.line(to:NSPoint(x:218,y:154))
tail.close()
fill(front,0xF5FCFF)
fill(tail,0xF5FCFF)
fill(rect(130,254,190,25,12.5),0x16394A)
fill(rect(130,202,119,25,12.5),0x168578)
try bitmap.representation(using:.png,properties:[:])!.write(to:URL(fileURLWithPath:"media/icon.png"))
