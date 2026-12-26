# Học qua phim

Trang học cụm từ theo phim: `https://lebaochau231hanu-cmyk.github.io/movie-corpus/learn/`. Dùng chung transcript trong `../subs`.

- `lessons/*.txt`: nội dung soạn tay, mỗi file là một Part của tập phim.
- `tools/build.py`: kiểm tra nội dung, tìm các câu có cụm đã dạy trong mọi transcript (mục "Gặp lại") và tạo `data/*.json`.
- `shows.json`: hộp phim, bối cảnh tiếng Việt của từng tập, nội dung từng Part và danh sách tập "Coming soon".
- `index.html`, `app.js`, `style.css`, `sound.js` (tiếng khi bấm): trang web. Đường đi: phim → Ep → Part → Day → nhóm cụm. Khi sửa file js hoặc css, tăng số `?v=` ở cả ba chỗ trong `index.html`. Tiến độ chỉ lưu trong trình duyệt của người học.

Sau khi thêm transcript hoặc sửa bài: `pip install openpyxl`, rồi chạy `python3 learn/tools/build.py` ở thư mục gốc và commit cả `data/`.

Mỗi tập khoảng 100 cụm (ưu tiên cụm, chỉ lấy từ đơn khi thật quan trọng). Hai Part không cần bằng nhau: Part nhiều cụm thì nhiều Day hơn, mỗi Day khoảng 15 đến 30 cụm. Mọi câu thoại được dạy đều cần tiếng phim trong `film/`.

Mỗi tập, và mỗi phim lẻ, có thêm một Special Part (`lessons/<tập>-sp.txt`): 50 đến 100 cụm khó hơn, không có trong các Part kia. Các Part kia chỉ có câu và cụm đời thường, dễ, hay gặp khi nói chuyện ("How'd it go?", "I'm good, thanks"). Phần này không chia Day, chỉ chia nhóm để làm bài tập, và không tính vào danh sách "Chưa làm" khi người học chưa đụng tới.

Phim lẻ (ví dụ The Intern): `@season 0`, `@episode 0`, bối cảnh ghi ở khóa `"0-0"` trong `shows.json`. Phim chia thành 3 đến 4 Part theo mạch truyện, ghi rõ từ phút nào tới phút nào. Mỗi Part có 2 đến 3 phân cảnh nối tiếp nhau thay cho Day: `@scenes tên ; tên ; tên` và `@days 2 2 2` (số nhóm của từng phân cảnh). Các nhóm và các cụm xếp theo thứ tự trong phim, không chồng thời gian lên nhau. Không chọn từ hiếm.

Cụm xuất hiện ở phim khác được nhắc hai chiều: thẻ từ có mục "Cũng gặp ở phim khác", và bài của phim sau có mục "Gặp lại" cho các cụm đã học ở phim trước.

## Đăng nhập

- Trang hỏi tên đăng nhập và mật khẩu, trình duyệt nhớ cho lần sau. `data/login.json` chỉ chứa mã băm. Đổi mật khẩu: `python3 learn/tools/login.py`, rồi commit tệp đó. Không ghi mật khẩu vào repo.
- Màn hình này chỉ chặn người xem thông thường: repo công khai nên ai mở thẳng repo vẫn đọc được nội dung bài.

## Giọng đọc

- `voices/<bài>.txt`: cảm xúc của từng câu, và nhân vật nói câu trong phim.
- `tools/voice.py`: nhờ Gemini TTS (Google AI Studio) đọc, cắt thành từng câu, lưu `audio/*.mp3` và `data/voices.json`. Chỉ tạo câu chưa có. Cách chạy ghi ở đầu tệp.
- `tools/voice_check.py`: nhờ Gemini chép lại các tệp để tìm câu đọc sai.
- Gói miễn phí cho khoảng 10 lượt gọi mỗi ngày với mỗi model. Câu chưa có bản thu thì trang dùng giọng của trình duyệt.
- Sửa câu tiếng Anh trong bài thì phải chạy lại `voice.py`, vì bản thu tìm theo đúng nguyên văn câu.

## Tiếng phim

- `film/*.mp3` và `data/film.json` (câu -> tên tệp): các đoạn ngắn của những câu thoại có trong bài. Không đưa tiếng nguyên tập vào đây.
- Muốn gỡ tiếng phim thì xóa `film/` và `data/film.json`. Trang tự dùng lại giọng đọc ở `audio/`.

## Định dạng bài

Các phần cách nhau bằng ` | `. Cụm cần học đặt trong `{ }`; nhiều đáp án thì viết `{đáp án chính|đáp án khác}`.

| Dòng | Nội dung |
| --- | --- |
| `@show`, `@season`, `@episode`, `@title`, `@file`, `@part`, `@from`, `@to`, `@days` | Thông tin phần phim; `@file` là tên file transcript, bỏ "Language Reactor - " và ".xlsx"; `@days 3 2` là Day 1 có 3 nhóm, Day 2 có 2 nhóm; `@special yes` là Special Part; `@scenes a ; b` là tên các phân cảnh thay cho Day |
| `== tên nhóm \| từ \| tới` | Bắt đầu một nhóm khoảng 7 đến 10 cụm |
| `# id \| cụm \| nghĩa \| mức \| phút` | Bắt đầu một cụm (`id` không trùng ở mọi bài) |
| `L câu trong phim \| dịch`, `H tiêu đề ngắn`, `S cảnh`, `U cách dùng`, `T dễ nhầm` | Thẻ từ. Câu thoại dài hơn 8 từ thì có dòng `H`: một khúc ngắn của câu, có {cụm}, hiện trên đầu thẻ; cả câu và bản dịch nằm bên dưới |
| `X bối cảnh \| câu \| dịch` | Đúng 4 dòng cho mỗi cụm |
| `G câu \| dịch` | Câu cho bài "Đổi bối cảnh" |
| `R câu tiếng Việt \| đáp án / đáp án` | Câu cho bài "Dịch ngược" |
| `P regex` | Mẫu để tìm cụm trong transcript |
| `C câu có ___ \| đúng* ; sai ; sai \| giải thích` | Bài "Chọn cụm hợp cảnh" |
| `D tình huống \| câu mẫu`, `W đề viết \| bài mẫu` | Bài nói và viết |

Thẻ từ hiện theo thứ tự: câu thoại trong phim (phần cần học tô vàng), công thức in đỏ đậm kèm nghĩa, cách dùng, dễ nhầm, rồi các ví dụ khác.

Dòng `T` (dễ nhầm) viết thành câu trọn vẹn cho người học A1–A2: nêu rõ câu nào, nghe ra sao, chỉ dùng khi nào, còn tình huống khác thì nói câu gì.

Cụm đã dạy ở bài trước thì không soạn lại: mục "Gặp lại" tự nhắc.
