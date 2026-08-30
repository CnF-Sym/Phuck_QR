CnF Works house fonts
=====================

Every face here is under the SIL Open Font License 1.1, which permits
embedding in and redistribution with software. They are committed to the
repository on purpose: a clean clone must build a byte-identical app.

  Titan One   — wordmarks, buttons, section headers   (the bubble)
  Caveat      — taglines, mission lines, accents      (the scrawl)
  Archivo     — tabs, labels, small caps, log text    (the clean one)

Full licence texts: OFL-TitanOne.txt, OFL-Caveat.txt, OFL-Archivo.txt


MODIFICATIONS
-------------
Titan One is shipped BYTE-FOR-BYTE UNMODIFIED. Its licence declares
"Reserved Font Name Titan", so a modified copy could not keep the name.

Caveat and Archivo have been modified by CnF Works. Neither declares a
Reserved Font Name, so the original family names are retained, as OFL
section 3 allows. The changes were:

  Caveat-SemiBold.ttf
    - variable font pinned to a static instance at wght=600
    - subset to Latin-1 plus common punctuation

  Archivo-Regular.ttf / Archivo-Bold.ttf
    - variable font pinned to static instances at wght=400 and wght=700,
      wdth=100, and given correct Regular/Bold name and OS/2 records so
      Tk and CSS resolve the weights properly
    - subset to Latin-1 plus common punctuation

Unmodified originals of all three: https://github.com/google/fonts


PREVIOUSLY USED, NOW REMOVED
----------------------------
Take No Prisoners, Super Kindly and DavysCrappyWrit were removed in 2026.
Take No Prisoners is freeware/non-commercial at source, and the Creative
Fabrica Single Sales Licence purchased for it expressly forbids "embedding
files, including fonts, into software, applications ... or websites".
Neither of the others carried a licence granting embedding either. They
must not be reintroduced into any shipped build.
