import sys,io
from pypdf import PdfReader
r=PdfReader(io.BytesIO(sys.stdin.buffer.read(21*1024*1024)))
for i in range(min(30,len(r.pages))):
 print((r.pages[i].extract_text() or '')[:12000])
