# GOV app — media manifest

Persona portraits, roster faces and the classroom scene used by the GOV school-management
web app. Every file was downloaded from the Pexels image CDN and checked by eye: each one is
a real photograph containing a visible, appropriately centred human face.

| file | pexels id | subject description | alt text (max 90 chars, describes the photo for screen readers) |
| --- | --- | --- | --- |
| bursar-320.jpg | 40062802 | Bursar portrait — Black woman in glasses, smiling, seated in an office | Smiling woman in glasses and a green top in a warm office setting |
| bursar-800.jpg | 40062802 | Bursar portrait — Black woman in glasses, smiling, seated in an office | Smiling woman in glasses and a green top in a warm office setting |
| classroom-1600.jpg | 5905919 | Classroom scene — Black teacher with a green headwrap holding papers, pupils seated at desks facing a whiteboard | Teacher with a green headwrap holding papers, pupils seated at classroom desks |
| owner-320.jpg | 33844621 | Owner portrait — Black man in a waistcoat and tie, studio shot, holding a jacket | Smiling man in a waistcoat and tie, holding a jacket over his shoulder |
| owner-800.jpg | 33844621 | Owner portrait — Black man in a waistcoat and tie, studio shot, holding a jacket | Smiling man in a waistcoat and tie, holding a jacket over his shoulder |
| parent-320.jpg | 2362887 | Parent portrait — Black woman smiling warmly, hands raised to her cheeks | Smiling woman with her hands raised to her cheeks, looking at the camera |
| parent-800.jpg | 2362887 | Parent portrait — Black woman smiling warmly, hands raised to her cheeks | Smiling woman with her hands raised to her cheeks, looking at the camera |
| pupil-1-320.jpg | 14164908 | Roster pupil — young girl in a plaid school uniform, raising one finger | Young girl in a plaid school uniform raising one finger and smiling |
| pupil-2-320.jpg | 11526757 | Roster pupil — schoolchild in a navy jumper and tie with a backpack | Schoolchild in a navy jumper and tie, hand on chin, wearing a backpack |
| pupil-3-320.jpg | 29037349 | Roster pupil — close-up of a young girl smiling softly | Close-up of a young girl smiling softly at the camera |
| pupil-4-320.jpg | 16229589 | Roster pupil — close-up of a smiling child with curly hair outdoors | Close-up of a smiling child with curly hair photographed outdoors |
| pupil-5-320.jpg | 30649813 | Roster pupil — boy in a white school shirt with a crest, outdoors by a school | Boy in a white school shirt with a crest, standing outside a school building |
| pupil-6-320.jpg | 36830932 | Roster pupil — schoolboy in a striped uniform leaning on a desk, two classmates behind | Schoolboy in a striped uniform leaning on a desk with two classmates behind him |
| staff-1-320.jpg | 20595361 | Teacher staff portrait — close-up of a smiling man against a warm background | Close-up of a smiling man against a warm brown background |
| staff-2-320.jpg | 40256350 | Teacher staff portrait — smiling man in a white t-shirt resting his head on his hand | Smiling man in a white t-shirt resting his head on his hand |
| staff-3-320.jpg | 12403526 | Teacher staff portrait — woman with long braids, studio shot on a dark background | Woman with long braids smiling in a studio portrait on a dark background |
| staff-4-320.jpg | 27394840 | Teacher staff portrait — woman with an afro, warm portrait, face resting on her hand | Woman with an afro resting her face on her hand and smiling gently |
| student-320.jpg | 8364052 | Student portrait — smiling Black schoolboy in a white uniform shirt at a classroom desk | Smiling schoolboy in a white uniform shirt, seated at a classroom desk |
| student-800.jpg | 8364052 | Student portrait — smiling Black schoolboy in a white uniform shirt at a classroom desk | Smiling schoolboy in a white uniform shirt, seated at a classroom desk |
| teacher-320.jpg | 7156135 | Teacher portrait — Black man in a light blue shirt beside a classroom whiteboard | Man in a light blue shirt standing beside a classroom whiteboard |
| teacher-800.jpg | 7156135 | Teacher portrait — Black man in a light blue shirt beside a classroom whiteboard | Man in a light blue shirt standing beside a classroom whiteboard |
| visitor-320.jpg | 29852895 | Visitor portrait — Black woman in a black blazer and white collared shirt | Smiling woman in a black blazer and white collared shirt |
| visitor-800.jpg | 29852895 | Visitor portrait — Black woman in a black blazer and white collared shirt | Smiling woman in a black blazer and white collared shirt |

## Licence and reuse

All photographs come from [Pexels](https://www.pexels.com) and are used under the Pexels
licence: free for commercial use, modification permitted, and no attribution is required
(credit is appreciated but not mandatory). The numeric id in the second column is the Pexels
photo id and can be pasted into `https://www.pexels.com/photo/<id>/` to reach the source
page for the original photographer.

Each person appears in only one slot. The six role portraits show six different people, the
four `staff-*.jpg` faces are four different adults, and the six `pupil-*.jpg` faces are six
different children. No person is reused across two slots, so a visitor browsing the app will
not see the same face twice under different names.

## Notes for whoever picks this up

- `*-320.jpg` and `*-800.jpg` are the same photograph and the same square face-centred crop
  (`fit=crop&crop=faces`) at two resolutions; the `320` variant is intended for avatars and
  list rows, the `800` variant for full-width cards and print.
- `classroom-1600.jpg` is the untouched wide photograph (served at `w=1600`, no crop).
- `student-320.jpg` / `student-800.jpg` are a black-and-white photograph. It was kept because
  the face is the clearest and most joyful of any Nigerian schoolchild portrait available,
  and a monochrome avatar sits cleanly under any persona brand colour.
- The `staff-*.jpg` files are close-up portraits rather than classroom shots, so their framing
  is consistent with one another in a roster grid. Their faces are large and legible at
  44 px avatar size.
