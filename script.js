
// ==============================
// 01. 歌曲数据及云端存储
// ==============================

let songs = [];

let currentCategory = "全部";
let categoryMode = "style";
let favoritesOnly = false;

const styles = [

    "温柔",

    "清醒",

    "国语",

    "粤语",

    "外语"
];

const songList = document.getElementById("songList");
const searchInput = document.getElementById("searchInput");
const categories = document.getElementById("categories");

function saveSongs() {
    // 暂时保留函数，后续接入云端保存
}

// ==============================
// 02. 歌曲筛选与搜索
// ==============================

function getFilteredSongs() {

    const keyword = searchInput.value

        .trim()

        .toLowerCase();

    return songs.filter(song => {

        // ==============================
        // 获取全部原唱歌手
        // ==============================

        const artistNames =
            getSongArtists(song.artist);


        // ==============================
        // 搜索歌曲名称及原唱歌手
        // ==============================

        const matchesSearch =

            song.name.toLowerCase().includes(keyword) ||

            artistNames.some(artist =>

                artist.toLowerCase().includes(keyword)

            ) ||

            formatSongArtists(song.artist)

                .toLowerCase()

                .includes(keyword);


        // ==============================
        // 曲风及多歌手分类筛选
        // ==============================

        const matchesCategory =

            matchesSongCategory(

                song,

                currentCategory
            );


        // ==============================
        // 收藏歌曲筛选
        // ==============================

        const matchesFavorite =

            !favoritesOnly ||

            (isAdmin && song.favorite);


        // ==============================
        // 返回符合全部条件的歌曲
        // ==============================

        return matchesSearch &&

            matchesCategory &&

            matchesFavorite;
    });
}


// ==============================
// 监听搜索框输入
// ==============================

searchInput.addEventListener(

    "input",

    renderSongs
);
// ==============================
// 03. 歌曲分类及数量统计
// ==============================

// 判断歌曲是否属于当前分类

function matchesSongCategory(song, group) {

    if (group === "全部") {

        return true;
    }

    // 按曲风分类

    if (categoryMode === "style") {

        return song.style === group;
    }

    // 按原唱歌手分类
    // 支持单人及多人原唱

    return getSongArtists(
        song.artist
    ).includes(group);
}


// ==============================
// 渲染歌曲分类
// ==============================

function renderCategories() {

    categories.replaceChildren();

    const groups = categoryMode === "style"

        // 曲风分类

        ? ["全部", ...new Set([

            ...styles,

            ...songs.map(song => song.style)

        ])]

        // 原唱歌手分类

        : ["全部", ...new Set(

            songs.flatMap(song =>

                getSongArtists(song.artist)
            )

        )];


    // 防止当前选中的分类已经不存在

    if (!groups.includes(currentCategory)) {

        currentCategory = "全部";
    }


    // 生成分类按钮及歌曲数量

    groups.forEach(group => {

        const count = songs.filter(song =>

            matchesSongCategory(song, group)

        ).length;

        const button =
            document.createElement("button");

        button.type = "button";

        if (group === currentCategory) {

            button.classList.add("selected");
        }

        button.textContent = group;

        const number =
            document.createElement("span");

        number.textContent = count + " 首";

        button.appendChild(number);

        button.onclick = () => {

            currentCategory = group;

            renderCategories();

            renderSongs();
        };

        categories.appendChild(button);
    });
}


// ==============================
// 切换曲风及歌手分类
// ==============================

document.getElementById("categoryMode")
    .addEventListener("change", event => {

        categoryMode = event.target.value;

        currentCategory = "全部";

        renderCategories();

        renderSongs();
    });

// ==============================
// 04. 显示歌曲列表
// ==============================

const favoriteSavingIds = new Set();

let guestRequestOperating = false;


// ==============================
// 粉丝专用点歌功能
// ==============================

async function submitGuestSongRequest(songId) {

    // 管理员使用原有点歌功能

    if (isAdmin) {

        openRequestDialog(songId);

        return;
    }


    // 防止重复提交

    if (guestRequestOperating) return;


    // 获取当前歌曲

    const song = songs.find(

        item => item.id === songId
    );

    if (!song) {

        showMusicAlert(

            "该歌曲不存在，请刷新歌单后重试。",

            "error",

            "点歌失败"
        );

        return;
    }


    // 锁定点歌按钮

    guestRequestOperating = true;

    renderSongs();

    try {

        // 获取本设备上一次使用的昵称

        let savedNickname = "";

        try {

            savedNickname =

    localStorage.getItem(

        "octaviaGuestNickname"

    ) || "";

        } catch (error) {

            console.warn(error);
        }


        // ==============================
        // 显示粉丝点歌弹窗
        // ==============================

        const input = await showMusicPrompt(

            "点歌歌曲：《" + song.name + "》\n" +

            "原唱：" +

            formatSongArtists(song.artist) +

            "\n\n" +

            "请输入你的粉丝昵称。\n\n" +

           "点歌时间将自动记录为北京时间，精确到分钟。",

            savedNickname,

            {

                type: "text",

                title: "我要点歌 ♡",

                placeholder: "请输入粉丝昵称",

                confirmText: "提交点歌",

                cancelText: "取消"
            }
        );


        // 用户取消或登录状态变化

        if (input === null || isAdmin) {

            return;
        }


        // 清理昵称

        const nickname = input.trim();


        // 验证昵称长度

        if (

            !nickname ||

            Array.from(nickname).length > 30

        ) {

            showMusicAlert(

                "请输入1至30个字符的粉丝昵称。",

                "warning",

                "昵称格式错误"
            );

            return;
        }


        // ==============================
        // 调用粉丝专用云端接口
        // ==============================

        const { data, error } =

            await supabaseClient.rpc(

                "submit_fan_request",

                {

                    target_song_id: song.id,

                    fan_nickname: nickname
                }
            );

        if (error) {

            throw error;
        }

        if (!data?.success) {

            throw new Error(

                "未收到有效的点歌成功结果"
            );
        }


        // ==============================
        // 保存本设备昵称
        // ==============================

        try {

            localStorage.setItem(

                "octaviaGuestNickname",

                nickname
            );

        } catch (error) {

            console.warn(error);
        }


        // 如果提交过程中切换成管理员
        // 重新读取云端点歌记录

        if (isAdmin) {

            await loadCloudRequests();

            return;
        }


        // ==============================
        // 点歌成功提示
        // ==============================

        showMusicAlert(

            "《" + song.name + "》\n\n" +

            "原唱：" +

            formatSongArtists(song.artist) +

            "\n\n" +

            "点歌昵称：" + nickname + "\n" +

            "点歌时间：" + data.request_time + "\n" +

            "当前状态：待演唱\n\n" +

            "你的点歌已经成功送达 ♡",

            "success",

            "点歌成功 ♡"
        );

    } catch (error) {

        console.error(

            "粉丝点歌失败：",

            error
        );

        let message =

            "暂时无法提交点歌，请稍后重试。";

        const allowedMessages = [

            "请输入1至30个字符的粉丝昵称",

            "该歌曲不存在",

            "当前点歌人数较多，请稍后再试",

            "点歌过于频繁，请稍后再试"
        ];

        if (

            allowedMessages.includes(error.message)

        ) {

            message = error.message;
        }

        if (!isAdmin) {

            showMusicAlert(

                message,

                "error",

                "点歌失败"
            );
        }

    } finally {

        guestRequestOperating = false;

        renderSongs();
    }
}


// ==============================
// 渲染歌曲列表
// ==============================

function renderSongs() {

    songList.replaceChildren();

    document.getElementById("songCount")
        .textContent = songs.length;

    const filteredSongs = getFilteredSongs();

    if (filteredSongs.length === 0) {

        const empty = document.createElement("div");

        empty.className = "empty";

        empty.textContent = songs.length === 0

            ? (isAdmin
                ? "暂无歌曲，等待添加 ♡"
                : "歌单暂时为空 ♡")

            : "没有找到符合条件的歌曲";

        songList.appendChild(empty);

        return;
    }

    filteredSongs.forEach(song => {

        const card = document.createElement("div");

        card.className = "song-card";

        const icon = document.createElement("div");

        icon.className = "song-icon";

        icon.textContent = "♫";

        const info = document.createElement("div");

        info.className = "song-info";

        const name = document.createElement("h3");

        name.textContent = song.name;

        const detail = document.createElement("p");


        // ==============================
        // 支持单人及多人原唱显示
        // ==============================

        detail.textContent =

            formatSongArtists(song.artist) +

            " · " +

            song.style;

        info.append(name, detail);

        card.append(icon, info);


        // ==============================
        // 游客专属歌曲卡片
        // ==============================

        if (!isAdmin) {

            const guestActions =
                document.createElement("div");

            guestActions.className =
                "guest-song-actions";


            // 粉丝点歌按钮

            const guestRequest =
                document.createElement("button");

            guestRequest.type = "button";

            guestRequest.className =
                "guest-song-request-button";

            guestRequest.textContent =
                "点歌 ♡";

            guestRequest.title =
                "点歌《" + song.name + "》";

            guestRequest.disabled =
                guestRequestOperating;

            guestRequest.onclick = () => {

                submitGuestSongRequest(song.id);
            };


            // 添加粉丝点歌按钮

            guestActions.appendChild(

                guestRequest
            );

            card.appendChild(guestActions);

            songList.appendChild(card);

            return;
        }


        // ==============================
        // 以下为管理员专属功能
        // ==============================

        // 最近一次演唱日期

        const lastSung = document.createElement("p");

        lastSung.className = "song-last-sung";

        let lastDate = song.lastSung || null;

        try {

            lastDate = getLastSungDate(song);

        } catch (error) {

            lastDate = song.lastSung || null;
        }

        lastSung.textContent = lastDate

            ? "上次演唱：" + lastDate

            : "暂无演唱记录";

        info.appendChild(lastSung);


        // ==============================
        // 云端收藏按钮
        // ==============================

        const favorite = document.createElement("button");

        favorite.type = "button";

        favorite.className = "favorite";

        favorite.textContent =

            song.favorite ? "♥" : "♡";

        favorite.title =

            song.favorite ? "取消收藏" : "收藏歌曲";

        favorite.disabled =

            favoriteSavingIds.has(song.id);

        favorite.onclick = async () => {

            // 检查管理员权限

            if (!isAdmin) {

                showMusicAlert(

                    "仅管理员可以收藏歌曲",

                    "warning",

                    "权限提示"
                );

                return;
            }


            // 防止重复点击

            if (favoriteSavingIds.has(song.id)) {

                return;
            }

            const newFavorite = !song.favorite;

            favoriteSavingIds.add(song.id);

            favorite.disabled = true;

            try {

                // 更新 Supabase 收藏状态

                const { data, error } =

                    await supabaseClient

                        .from("songs")

                        .update({

                            favorite: newFavorite
                        })

                        .eq("id", song.id)

                        .select("id")

                        .maybeSingle();

                if (error) {

                    throw error;
                }

                if (!data) {

                    throw new Error(

                        "歌曲不存在或没有操作权限"
                    );
                }


                // 仅在云端保存成功后更新页面

                if (isAdmin) {

                    const currentSong = songs.find(

                        s => s.id === song.id
                    );

                    if (currentSong) {

                        currentSong.favorite =
                            newFavorite;
                    }
                }

                console.log(

                    newFavorite

                        ? "歌曲收藏成功 ♡"

                        : "已取消收藏 ♡"
                );

            } catch (error) {

                console.error(

                    "收藏状态更新失败：",

                    error
                );

                if (isAdmin) {

                    showMusicAlert(

                        "收藏操作失败：" +

                        error.message,

                        "error",

                        "收藏失败"
                    );
                }

            } finally {

                favoriteSavingIds.delete(song.id);

                favorite.disabled = false;

                renderSongs();
            }
        };


        // ==============================
        // 编辑按钮
        // ==============================

        const edit = document.createElement("button");

        edit.type = "button";

        edit.className = "edit-button";

        edit.textContent = "编辑";

        edit.onclick = () => {

            if (!isAdmin) return;

            editSong(song.id);
        };


        // ==============================
        // 删除按钮
        // ==============================

        const remove = document.createElement("button");

        remove.type = "button";

        remove.className = "delete-button";

        remove.textContent = "删除";

        remove.onclick = () => {

            if (!isAdmin) return;

            deleteSong(song.id);
        };


        // ==============================
        // 记录演唱按钮
        // ==============================

        const singing = document.createElement("button");

        singing.type = "button";

        singing.className = "song-singing-button";

        singing.textContent = "记录演唱";

        singing.onclick = () => {

            if (!isAdmin) return;

            recordSongSinging(song.id);

            renderSongs();
        };


        // ==============================
        // 管理员快捷点歌按钮
        // ==============================

        const request = document.createElement("button");

        request.type = "button";

        request.className = "song-request-button";

        request.textContent = "点歌";

        request.onclick = () => {

            if (!isAdmin) return;

            openRequestDialog(song.id);
        };


        // ==============================
        // 歌曲操作按钮区域
        // ==============================

        const actions = document.createElement("div");

        actions.className = "song-actions";

        actions.append(

            favorite,

            edit,

            remove,

            singing,

            request
        );

        card.appendChild(actions);

        songList.appendChild(card);
    });
}

// ==============================
// 05. 添加歌曲
// ==============================

function addSong() {

    openSongDialog(null);
}

document.getElementById("addButton")

    .addEventListener("click", addSong);

// ==============================
// 06. 编辑歌曲
// ==============================

function editSong(id) {
    openSongDialog(id);
}

// ==============================
// 07. 删除歌曲
// ==============================

let songDeleting = false;

async function deleteSong(id) {

    // 检查管理员权限

    if (!isAdmin) {

        showMusicAlert("仅管理员可以删除歌曲");

        return;
    }

    // 防止重复删除

    if (songDeleting) return;

    const song = songs.find(s => s.id === id);

    if (!song) return;

    const confirmed = await showMusicConfirm(

    "确定删除《" + song.name + "》吗？\n\n" +

    "删除后将从云端歌单中移除，" +

    "但历史点歌及演唱记录将保留。",

    "删除歌曲",

    "确认删除"
);

if (!isAdmin || songDeleting) return;

    if (!confirmed) return;

    songDeleting = true;

    try {

        // 从 Supabase 云端删除歌曲

        const { data, error } = await supabaseClient
            .from("songs")
            .delete()
            .eq("id", id)
            .select("id")
            .maybeSingle();

        if (error) {

            throw error;
        }

        if (!data) {

            throw new Error(
                "歌曲不存在或没有删除权限"
            );
        }

        // 恢复默认筛选状态

        currentCategory = "全部";

        favoritesOnly = false;

        searchInput.value = "";

        updateFavoriteButton();

        // 重新加载云端歌单

        await loadCloudSongs();

        console.log("歌曲已从云端删除 ♡");

        showMusicAlert("歌曲删除成功 ♡");

    } catch (error) {

        console.error("歌曲删除失败：", error);

        showMusicAlert("删除失败：" + error.message);

    } finally {

        songDeleting = false;
    }
}
// ==============================
// 08. 我的收藏
// ==============================

function updateFavoriteButton() {

    const button = document.getElementById(
        "favoriteButton"
    );

    button.innerHTML = favoritesOnly
        ? "<span>♥</span>显示全部"
        : "<span>♡</span>我的收藏";
}

document.getElementById("favoriteButton")
    .addEventListener("click", () => {

        favoritesOnly = !favoritesOnly;

        currentCategory = "全部";

        updateFavoriteButton();
        renderCategories();
        renderSongs();
    });


// ==============================
// 09. 随机点歌
// ==============================

document.getElementById("randomButton")
    .addEventListener("click", () => {

        const available = getFilteredSongs();

        if (available.length === 0) {

            showMusicAlert("当前没有可以抽取的歌曲");

            return;
        }

        const index = Math.floor(
            Math.random() * available.length
        );

        const song = available[index];

        showMusicAlert(
            "♫ 今天唱这首吧！\n\n" +
            "歌名：" + song.name + "\n" +
            "歌手：" + song.artist + "\n" +
            "曲风：" + song.style
        );
    });


// ==============================
// 10. 初始化网页
// ==============================

renderCategories();
renderSongs();

// ==============================
// 11. 添加与编辑歌曲弹窗
// ==============================

let editingSongId = null;
let selectedStyle = "流行";
let songSaving = false;

const songDialog =
    document.getElementById("songDialog");

const songForm =
    document.getElementById("songForm");


// ==============================
// 加载已有原唱歌手下拉名单
// ==============================

function updateSongArtistNames() {

    const container =
        document.getElementById("songArtistNames");

    container.replaceChildren();

    // 提取正式歌单及待学歌曲中的所有歌手

    const allArtists = [...new Set([

        ...songs.flatMap(song =>

            getSongArtists(song.artist)
        ),

        ...learningSongs.flatMap(song =>

            getSongArtists(song.artist)
        )

    ])].filter(Boolean);

    // 按歌手名称排序

    allArtists.sort((a, b) =>

        a.localeCompare(b, "zh-CN")
    );

    // 生成下拉选项

    allArtists.forEach(artist => {

        const option =
            document.createElement("option");

        option.value = artist;

        container.appendChild(option);
    });
}


// ==============================
// 多位原唱歌手管理
// ==============================

function addSongArtistInput(value = "") {

    const container =
        document.getElementById("extraSongArtists");

    const row =
        document.createElement("div");

    row.className = "song-artist-row";

    const input =
        document.createElement("input");

    input.type = "text";

    input.className = "extra-song-artist";

    input.placeholder = "输入或选择其他原唱歌手";

    input.value = value;

    input.autocomplete = "off";

    // 绑定原唱歌手下拉名单

    input.setAttribute(
        "list",
        "songArtistNames"
    );

    // 删除额外原唱歌手按钮

    const removeButton =
        document.createElement("button");

    removeButton.type = "button";

    removeButton.className = "remove-artist-button";

    removeButton.textContent = "×";

    removeButton.setAttribute(
        "aria-label",
        "删除此歌手"
    );

    removeButton.onclick = () => {

        if (songSaving) return;

        row.remove();
    };

    row.appendChild(input);

    row.appendChild(removeButton);

    container.appendChild(row);

    return input;
}


// ==============================
// 初始化原唱歌手输入框
// ==============================

function renderSongArtistInputs(artist = "") {

    const container =
        document.getElementById("extraSongArtists");

    container.replaceChildren();

    const artistNames =
        getSongArtists(artist);

    const firstArtist =
        document.getElementById("songArtist");

    firstArtist.value = artistNames[0] || "";

    // 第一位原唱歌手绑定下拉列表

    firstArtist.setAttribute(
        "list",
        "songArtistNames"
    );

    firstArtist.placeholder =
        "输入或选择原唱歌手";

    // 自动生成其他原唱歌手输入框

    artistNames.slice(1).forEach(name => {

        addSongArtistInput(name);
    });
}


// ==============================
// 获取全部原唱歌手
// ==============================

function collectSongArtists() {

    const artistValues = [

        document.getElementById("songArtist")
            .value,

        ...Array.from(

            document.querySelectorAll(
                "#extraSongArtists .extra-song-artist"
            )

        ).map(input => input.value)
    ];

    return formatSongArtists(

        artistValues.join(" / ")
    );
}


// ==============================
// 添加原唱歌手按钮
// ==============================

document.getElementById("addSongArtistButton")
    .onclick = () => {

        if (!isAdmin || songSaving) return;

        const input = addSongArtistInput();

        input.focus();
    };


// ==============================
// 渲染曲风选项
// ==============================

function renderStyleOptions() {

    const container =
        document.getElementById("styleOptions");

    container.replaceChildren();

    const allStyles = [...new Set([

        ...styles,

        ...songs.map(s => s.style)
    ])];

    allStyles.forEach(style => {

        const button =
            document.createElement("button");

        button.type = "button";

        button.textContent = style;

        if (style === selectedStyle) {

            button.classList.add("selected");
        }

        button.onclick = () => {

            if (songSaving) return;

            selectedStyle = style;

            renderStyleOptions();
        };

        container.appendChild(button);
    });
}


// ==============================
// 打开添加或编辑歌曲弹窗
// ==============================

function openSongDialog(id = null) {

    // 检查管理员权限

    if (!isAdmin) {

        showMusicAlert("仅管理员可以管理歌曲");

        return;
    }

    if (songSaving) return;

    editingSongId = id;

    const song =
        songs.find(s => s.id === id);

    document.getElementById("dialogTitle")
        .textContent = song

        ? "♫ 编辑歌曲"

        : "♫ 添加歌曲";


    // 歌曲名称保持普通输入框

    document.getElementById("songName")
        .value = song ? song.name : "";


    // 自动加载已有原唱歌手下拉名单

    updateSongArtistNames();


    // 自动识别单人或多人原唱

    renderSongArtistInputs(

        song ? song.artist : ""
    );


    // 设置歌曲曲风

    selectedStyle = song

        ? song.style

        : "抒情";

    renderStyleOptions();

    songDialog.showModal();
}


// ==============================
// 提交歌曲表单并保存至云端
// ==============================

songForm.addEventListener(

    "submit",

    async event => {

        event.preventDefault();

        // 检查管理员权限

        if (!isAdmin) {

            showMusicAlert("仅管理员可以管理歌曲");

            return;
        }

        // 防止重复提交

        if (songSaving) return;

        const name = document

            .getElementById("songName")

            .value.trim();


        // 获取全部原唱歌手

        const artist = collectSongArtists();


        // 验证歌曲资料

        if (!name || !artist) {

            showMusicAlert("请填写歌名和至少一位原唱歌手");

            return;
        }

        const submitButton =
            songForm.querySelector(
                'button[type="submit"]'
            );

        const originalText =
            submitButton?.textContent;

        const targetSongId = editingSongId;

        const targetStyle = selectedStyle;

        songSaving = true;

        if (submitButton) {

            submitButton.disabled = true;

            submitButton.textContent = "保存中...";
        }

        try {

            if (targetSongId === null) {

                // 添加歌曲到云端

                const newSong = {

                    id: Date.now(),

                    name: name,

                    artist: artist,

                    style: targetStyle,

                    favorite: false,

                    createdAt:
                        new Date().toISOString(),

                    lastSung: null
                };

                await insertCloudSong(newSong);

            } else {

                // 更新云端歌曲

                const { data, error } =
                    await supabaseClient

                        .from("songs")

                        .update({

                            name: name,

                            artist: artist,

                            style: targetStyle
                        })

                        .eq("id", targetSongId)

                        .select("id")

                        .maybeSingle();

                if (error) {

                    throw error;
                }

                if (!data) {

                    throw new Error(

                        "歌曲不存在或没有编辑权限"
                    );
                }
            }


            // 恢复默认筛选状态

            currentCategory = "全部";

            favoritesOnly = false;

            searchInput.value = "";

            updateFavoriteButton();


            // 关闭弹窗

            songDialog.close();


            // 重新读取云端最新歌单

            await loadCloudSongs();

        } catch (error) {

            console.error(

                "歌曲保存失败：",

                error
            );

            showMusicAlert("保存失败：" + error.message);

        } finally {

            songSaving = false;

            if (submitButton) {

                submitButton.disabled = false;

                submitButton.textContent = originalText;
            }
        }
    }
);


// ==============================
// 关闭歌曲弹窗
// ==============================

document.getElementById("closeSongDialog")
    .onclick = () => {

        if (!songSaving) {

            songDialog.close();
        }
    };


// ==============================
// 取消添加或编辑
// ==============================

document.getElementById("cancelSongDialog")
    .onclick = () => {

        if (!songSaving) {

            songDialog.close();
        }
    };


// ==============================
// 防止保存过程中按 ESC 关闭弹窗
// ==============================

songDialog.addEventListener(

    "cancel",

    event => {

        if (songSaving) {

            event.preventDefault();
        }
    }
);


// ==============================
// 12. 粉丝点歌数据及云端存储
// ==============================

// 不再读取原来的本地测试数据

let requests = [];

let fans = [];


// 保留原有保存函数兼容性

function saveRequests() {
    // 云端写入由对应操作函数负责
}


// ==============================
// 获取中国北京时间当天日期
// ==============================

function todayDate() {

    const parts = new Intl.DateTimeFormat(

        "zh-CN",

        {

            timeZone: "Asia/Shanghai",

            year: "numeric",

            month: "2-digit",

            day: "2-digit"
        }

    ).formatToParts(new Date());

    const values = {};

    parts.forEach(part => {

        values[part.type] = part.value;
    });

    return (

        values.year + "-" +

        values.month + "-" +

        values.day
    );
}

// ==============================
// 13. 页面切换功能
// ==============================

const homePage = document.querySelector("main.app");

const requestPage =
    document.getElementById("requestPage");

const fanPage =
    document.getElementById("fanPage");

const navButtons =
    document.querySelectorAll(".navigation button");

function showPage(page) {

    homePage.hidden = page !== "home";

    requestPage.hidden = page !== "request";

    fanPage.hidden = page !== "fan";

    document.getElementById("learnPage")
        .hidden = page !== "learn";
        document.getElementById("profilePage")
    .hidden = page !== "profile";

    document.getElementById("rankingPage")
    .hidden = page !== "ranking";

    document.getElementById("forgottenPage")
    .hidden = page !== "forgotten";

    document.getElementById("statisticsPage")
    .hidden = page !== "statistics";

    navButtons.forEach(button => {
        button.classList.remove("active");
    });

    if (page === "home") {
        navButtons[0].classList.add("active");
    }

    if (page === "request") {
        navButtons[1].classList.add("active");
    }

   if (page === "fan") {
    navButtons[2].classList.add("active");
    renderFans();
}

    window.scrollTo(0, 0);
}

navButtons[0].onclick = () => showPage("home");

navButtons[1].onclick = () => showPage("request");

navButtons[2].onclick = () => showPage("fan");
navButtons[3].onclick = () => showPage("learn");
navButtons[4].onclick = () => showPage("profile");

document.getElementById("historyButton")
    .onclick = () => showPage("request");

    // ==============================
// 14. 打开新增点歌弹窗
// ==============================

const requestDialog =
    document.getElementById("requestDialog");

let requestSaving = false;

function openRequestDialog(songId = null) {

    // 检查管理员权限

    if (!isAdmin) {

        showMusicAlert("仅管理员可以记录点歌");

        return;
    }

    if (requestSaving) return;

    if (songs.length === 0) {

        showMusicAlert("请先添加歌曲，再记录点歌");

        return;
    }

    const select =
        document.getElementById("requestSong");

    select.replaceChildren();

    songs.forEach(song => {

        const option =
            document.createElement("option");

        option.value = song.id;

        option.textContent =
            song.name + " — " + song.artist;

        select.appendChild(option);
    });

    if (songId !== null) {

        select.value = songId;
    }

    const fanNames =
        document.getElementById("fanNames");

    fanNames.replaceChildren();

    fans.forEach(fan => {

        const option =
            document.createElement("option");

        option.value = fan.name;

        fanNames.appendChild(option);
    });

    document.getElementById("fanName")
        .value = "";

    document.getElementById("requestDate")
        .value = todayDate();

    document.getElementById("requestStatus")
        .value = "pending";

    requestDialog.showModal();
}

document.getElementById("addRequestButton")
    .onclick = () => openRequestDialog();

document.getElementById("cancelRequest")
    .onclick = () => {

        if (!requestSaving) {

            requestDialog.close();
        }
    };

// 防止保存过程中按 ESC 关闭弹窗

requestDialog.addEventListener("cancel", event => {

    if (requestSaving) {

        event.preventDefault();
    }
});


// ==============================
// 15. 保存粉丝点歌记录
// ==============================

document.getElementById("requestForm")
    .addEventListener("submit", async event => {

        event.preventDefault();

        if (!isAdmin) {

            showMusicAlert("仅管理员可以添加点歌记录");

            return;
        }

        if (requestSaving) return;

        const songId = document
            .getElementById("requestSong").value;

        const song = songs.find(
            s => String(s.id) === songId
        );

        const fanName = document
            .getElementById("fanName")
            .value.trim();

        const date = document
            .getElementById("requestDate").value;

        const status = document
            .getElementById("requestStatus").value;

        if (!song || !fanName || !date) {

            showMusicAlert("请填写完整的点歌信息");

            return;
        }

        const submitButton = document
            .getElementById("requestForm")
            .querySelector('button[type="submit"]');

        const originalText =
            submitButton?.textContent;

        requestSaving = true;

        if (submitButton) {

            submitButton.disabled = true;

            submitButton.textContent = "保存中...";
        }

        try {

            // 在云端查找已有粉丝

            const {
                data: existingFans,
                error: findError
            } = await supabaseClient
                .from("fans")
                .select("id, name, created_at")
                .eq("name", fanName)
                .order("created_at", {
                    ascending: true
                })
                .limit(1);

            if (findError) {

                throw findError;
            }

            let fan = existingFans?.[0];

            // 自动创建新粉丝档案

            if (!fan) {

                const { data, error } =
                    await supabaseClient
                        .from("fans")
                        .insert({

                            id: Date.now(),

                            name: fanName,

                            created_at:
                                new Date().toISOString()
                        })
                        .select("id, name, created_at")
                        .single();

                if (error) {

                    throw error;
                }

                fan = data;
            }

            // 再次检查管理员身份

            if (!isAdmin) {

                throw new Error("登录状态已失效");
            }

            // 保存独立的云端点歌记录

            const { error: requestError } =
                await supabaseClient
                    .from("requests")
                    .insert({

                        id: Date.now(),

                        song_id: song.id,

                        song_name: song.name,

                        artist: song.artist,

                        style: song.style,

                        fan_id: fan.id,

                        date: date,

                        status: status,

                        sung_date: status === "sung"
                            ? date
                            : null
                    });

            if (requestError) {

                throw requestError;
            }

            // 关闭弹窗

            requestDialog.close();

            // 重新加载云端数据

            await loadCloudRequests();

            console.log(
                "云端点歌记录保存成功 ♡"
            );

            showMusicAlert("点歌记录保存成功 ♡");

        } catch (error) {

            console.error(
                "点歌记录保存失败：",
                error
            );

            showMusicAlert("保存失败：" + error.message);

            if (isAdmin) {

                await loadCloudRequests();
            }

        } finally {

            requestSaving = false;

            if (submitButton) {

                submitButton.disabled = false;

                submitButton.textContent =
                    originalText;
            }
        }
    });


// ==============================
// 16. 显示点歌历史记录
// ==============================

// 防止同一条记录重复操作

const requestOperatingIds = new Set();


function makeElement(tag, className, text) {

    const element = document.createElement(tag);

    if (className) {

        element.className = className;
    }

    if (text !== undefined) {

        element.textContent = text;
    }

    return element;
}


// ==============================
// 统一格式化北京时间
// ==============================

function formatBeijingDateTime(value) {

    if (!value) return "";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {

        return "";
    }

    const parts = new Intl.DateTimeFormat(

        "zh-CN",

        {

            timeZone: "Asia/Shanghai",

            year: "numeric",

            month: "2-digit",

            day: "2-digit",

            hour: "2-digit",

            minute: "2-digit",

            hourCycle: "h23"
        }

    ).formatToParts(date);

    const values = {};

    parts.forEach(part => {

        values[part.type] = part.value;
    });

    return (

        values.year + "-" +

        values.month + "-" +

        values.day + " " +

        values.hour + ":" +

        values.minute
    );
}


// ==============================
// 获取点歌时间显示文字
// ==============================

function getRequestDisplayTime(record) {

    const createdTime =
        formatBeijingDateTime(record.createdAt);

    if (!createdTime) {

        return record.date || "未知日期";
    }

    // 历史补录日期与实际创建日期不一致时
    // 保留原始点歌日期，不虚构具体时间

    if (

        record.date &&

        createdTime.slice(0, 10) !== record.date

    ) {

        return record.date;
    }

    return createdTime;
}


// ==============================
// 点歌时间排序
// ==============================

function compareRequestTime(a, b) {

    // 优先按照点歌日期排序

    const dateComparison =

        (b.date || "").localeCompare(

            a.date || ""
        );

    if (dateComparison !== 0) {

        return dateComparison;
    }


    // 同一天按照真实提交时间排序

    const timeA = Date.parse(a.createdAt);

    const timeB = Date.parse(b.createdAt);

    const validA = Number.isFinite(timeA);

    const validB = Number.isFinite(timeB);

    if (validA && validB) {

        return timeB - timeA ||

            Number(b.id) - Number(a.id);
    }

    if (validA) return -1;

    if (validB) return 1;

    return Number(b.id) - Number(a.id);
}


// ==============================
// 获取粉丝昵称
// ==============================

function getFanName(id) {

    const fan = fans.find(f => f.id === id);

    return fan ? fan.name : "未知粉丝";
}


// ==============================
// 获取点歌歌曲信息
// ==============================

function getRequestSong(record) {

    return songs.find(
        s => s.id === record.songId
    ) || {

        name: record.songName,

        artist: record.artist,

        style: record.style
    };
}


// ==============================
// 更新点歌统计数字
// ==============================

function updateRequestCounts() {

    document.getElementById("requestCount")
        .textContent = isAdmin
            ? requests.length
            : 0;

    document.getElementById("fanCount")
        .textContent = isAdmin
            ? fans.length
            : 0;

    document.getElementById("totalRequests")
        .textContent = isAdmin
            ? requests.length
            : 0;

    document.getElementById("totalSung")
        .textContent = isAdmin
            ? requests.filter(
                r => r.status === "sung"
            ).length
            : 0;

    document.getElementById("totalPending")
        .textContent = isAdmin
            ? requests.filter(
                r => r.status === "pending"
            ).length
            : 0;
}


// ==============================
// 云端切换演唱状态
// ==============================

async function toggleCloudRequestStatus(record) {

    if (!isAdmin) {

        showMusicAlert(

            "仅管理员可以修改演唱状态",

            "warning",

            "权限提示"
        );

        return;
    }

    if (requestOperatingIds.has(record.id)) {

        return;
    }

    requestOperatingIds.add(record.id);

    const newStatus =

        record.status === "sung"

            ? "pending"

            : "sung";


    // 演唱日期统一使用北京时间

    const newSungDate =

        newStatus === "sung"

            ? formatBeijingDateTime(
                new Date()
            ).slice(0, 10)

            : null;

    renderRequests();

    try {

        const { data, error } =

            await supabaseClient

                .from("requests")

                .update({

                    status: newStatus,

                    sung_date: newSungDate
                })

                .eq("id", record.id)

                .eq("status", record.status)

                .select("id")

                .maybeSingle();

        if (error) {

            throw error;
        }

        if (!data) {

            throw new Error(

                "记录不存在、状态已发生变化或没有修改权限"
            );
        }

        if (!isAdmin) return;

        await loadCloudRequests();

        if (!isAdmin) return;

        renderSongs();

        renderForgottenSongs();

        renderStatistics();

        console.log(

            "演唱状态已同步至云端 ♡"
        );

    } catch (error) {

        console.error(

            "演唱状态更新失败：",

            error
        );

        if (isAdmin) {

            showMusicAlert(

                "更新失败：" + error.message,

                "error",

                "更新失败"
            );
        }

    } finally {

        requestOperatingIds.delete(record.id);

        renderRequests();

        renderSongs();
    }
}


// ==============================
// 云端删除点歌记录
// ==============================

async function deleteCloudRequest(record) {

    if (!isAdmin) {

        showMusicAlert(

            "仅管理员可以删除点歌记录",

            "warning",

            "权限提示"
        );

        return;
    }

    if (requestOperatingIds.has(record.id)) {

        return;
    }

    const confirmed = await showMusicConfirm(

        "确定删除这条点歌记录？\n\n" +

        "歌曲：" +

        getRequestSong(record).name +

        "\n" +

        "粉丝：" +

        getFanName(record.fanId) +

        "\n" +

        "点歌时间：" +

        getRequestDisplayTime(record) +

        "\n\n" +

        "删除后不会影响粉丝档案和歌曲本身。",

        "删除点歌记录",

        "确认删除"
    );

    if (

        !confirmed ||

        !isAdmin ||

        requestOperatingIds.has(record.id)

    ) {

        return;
    }

    requestOperatingIds.add(record.id);

    renderRequests();

    try {

        const { data, error } =

            await supabaseClient

                .from("requests")

                .delete()

                .eq("id", record.id)

                .select("id")

                .maybeSingle();

        if (error) {

            throw error;
        }

        if (!data) {

            throw new Error(

                "记录不存在或没有删除权限"
            );
        }

        if (!isAdmin) return;

        await loadCloudRequests();

        if (!isAdmin) return;

        renderSongs();

        renderForgottenSongs();

        renderStatistics();

        console.log(

            "云端点歌记录删除成功 ♡"
        );

    } catch (error) {

        console.error(

            "点歌记录删除失败：",

            error
        );

        if (isAdmin) {

            showMusicAlert(

                "删除失败：" + error.message,

                "error",

                "删除失败"
            );
        }

    } finally {

        requestOperatingIds.delete(record.id);

        renderRequests();

        renderSongs();
    }
}


// ==============================
// 渲染点歌历史列表
// ==============================

function renderRequests() {

    updateRequestCounts();

    const container =

        document.getElementById("requestList");

    container.replaceChildren();


    // 游客不显示任何私人点歌记录

    if (!isAdmin) return;

    const keyword = document

        .getElementById("requestSearch")

        .value.trim().toLowerCase();


    // ==============================
    // 搜索点歌记录
    // 支持日期及具体时间
    // ==============================

    const filtered = requests.filter(record => {

        const song = getRequestSong(record);

        const text = [

            song.name,

            song.artist,

            formatSongArtists(song.artist),

            song.style,

            getFanName(record.fanId),

            record.date,

            getRequestDisplayTime(record)

        ].join(" ").toLowerCase();

        return text.includes(keyword);

    }).sort(compareRequestTime);


    // 按照最新点歌记录排列歌曲分组

    const songIds = [

        ...new Set(

            filtered.map(r => r.songId)
        )
    ];

    if (songIds.length === 0) {

        container.appendChild(

            makeElement(

                "div",

                "empty",

                "暂无点歌记录 ♡"
            )
        );

        return;
    }

    songIds.forEach(id => {

        const records = filtered.filter(

            r => r.songId === id

        ).sort(compareRequestTime);

        const song = getRequestSong(records[0]);

        const card =

            makeElement("div", "request-card");

        const header =

            makeElement("div", "request-header");

        const info = makeElement("div");

        info.append(

            makeElement(

                "h3",

                "",

                song.name
            ),

            makeElement(

                "p",

                "",

                formatSongArtists(song.artist) +

                " · " +

                song.style
            )
        );


        // 累计点歌次数

        const total = requests.filter(

            r => r.songId === id

        ).length;

        const count = makeElement(

            "span",

            "request-count",

            "累计 " + total + " 次"
        );

        header.append(info, count);

        card.appendChild(header);

        records.forEach(record => {

            const row =

                makeElement("div", "request-row");

            const fanName =

                getFanName(record.fanId);

            const avatar = makeElement(

                "div",

                "fan-avatar",

                Array.from(fanName)[0] || "♡"
            );

            const info =

                makeElement("div", "request-info");


            // ==============================
            // 粉丝昵称
            // ==============================

            const fanLink = makeElement(

                "button",

                "fan-link",

                fanName + " 点歌"
            );

            fanLink.type = "button";

            fanLink.onclick = () => {

                if (!isAdmin) return;

                showFanDetail(record.fanId);
            };


            // ==============================
            // 北京时间点歌日期及时间
            // ==============================

            const date = makeElement(

                "span",

                "request-date",

                getRequestDisplayTime(record)
            );

            const createdTime =

                formatBeijingDateTime(
                    record.createdAt
                );

            date.title =

                createdTime

                    ? "记录创建时间：" +

                      createdTime +

                      "（北京时间）"

                    : "历史记录仅保存了日期";

            info.append(fanLink, date);


            // ==============================
            // 演唱状态按钮
            // ==============================

            const status = makeElement(

                "button",

                "status-button",

                record.status === "sung"

                    ? "已演唱"

                    : "未演唱"
            );

            status.type = "button";

            if (record.status === "sung") {

                status.classList.add("sung");
            }

            status.disabled =

                requestOperatingIds.has(record.id);


            // 点击后直接同步云端

            status.onclick = () => {

                if (!isAdmin) return;

                toggleCloudRequestStatus(record);
            };


            // ==============================
            // 删除点歌记录
            // ==============================

            const remove = makeElement(

                "button",

                "delete-button",

                "删除"
            );

            remove.type = "button";

            remove.disabled =

                requestOperatingIds.has(record.id);

            remove.onclick = () => {

                if (!isAdmin) return;

                deleteCloudRequest(record);
            };

            row.append(

                avatar,

                info,

                status,

                remove
            );

            card.appendChild(row);
        });

        container.appendChild(card);
    });
}


// ==============================
// 初始化点歌记录
// ==============================

renderRequests();


// ==============================
// 底部导航栏选中颜色
// ==============================

document.querySelectorAll(".navigation button")

    .forEach(button => {

        button.addEventListener("click", () => {

            document.querySelectorAll(

                ".navigation button"

            ).forEach(item => {

                item.classList.remove("active");
            });

            button.classList.add("active");
        });
    });


// ==============================
// 点歌历史实时搜索
// ==============================

document.getElementById("requestSearch")

    .addEventListener("input", renderRequests);

    // ==============================
// 17. 粉丝专属档案列表
// ==============================

function renderFans() {

    const container =
        document.getElementById("fanList");

    container.hidden = false;

    document.getElementById("fanSearch")
        .hidden = false;

    document.getElementById("fanDetail")
        .hidden = true;

    container.replaceChildren();

    container.replaceChildren();

    if (fans.length === 0) {

        container.appendChild(
            makeElement(
                "div",
                "empty",
                "暂无粉丝档案 ♡"
            )
        );

        return;
    }

    const keyword = document
    .getElementById("fanSearch")
    .value.trim().toLowerCase();

const filteredFans = fans.filter(fan =>
    fan.name.toLowerCase().includes(keyword)
);

filteredFans.forEach(fan => {

        const records = requests.filter(
            r => r.fanId === fan.id
        );

        const uniqueSongs = new Set(
            records.map(r => r.songId)
        ).size;

        const card =
            makeElement("button", "fan-card");

        const avatar = makeElement(
            "div",
            "fan-avatar",
            fan.name.charAt(0)
        );

        const info =
            makeElement("div", "fan-info");

        info.append(
            makeElement("h3", "", fan.name),
            makeElement(
                "p", "",
                "累计点歌 " + records.length +
                " 次 · " + uniqueSongs + " 首歌曲"
            )
        );

        card.append(
            avatar,
            info,
            makeElement("span", "", "›")
        );

        card.onclick = () => {
    showFanDetail(fan.id);
};

container.appendChild(card);
    });
}

renderFans();

// 粉丝昵称实时搜索

document.getElementById("fanSearch")
    .addEventListener("input", renderFans);

 // ==============================
// 18. 粉丝专属档案详情
// ==============================

const fanOperatingIds = new Set();

function showFanDetail(fanId) {

    // 检查管理员权限

    if (!isAdmin) return;

    const fan = fans.find(
        f => f.id === fanId
    );

    if (!fan) return;

    showPage("fan");

    document.getElementById("fanList")
        .hidden = true;

    document.getElementById("fanSearch")
        .hidden = true;

    const detail =
        document.getElementById("fanDetail");

    detail.hidden = false;

    detail.replaceChildren();


    // ==============================
    // 返回按钮
    // ==============================

    const back = makeElement(

        "button",

        "back-button",

        "‹ 返回粉丝列表"
    );

    back.type = "button";

    back.onclick = () => {

        if (!isAdmin) return;

        detail.hidden = true;

        document.getElementById("fanList")
            .hidden = false;

        document.getElementById("fanSearch")
            .hidden = false;

        renderFans();
    };

    detail.appendChild(back);


    // ==============================
    // 粉丝个人资料
    // ==============================

    const profile =
        makeElement("div", "fan-profile");

    profile.append(

        makeElement(

            "div",

            "fan-avatar",

            Array.from(fan.name)[0] || "♡"
        ),

        makeElement(

            "h2",

            "",

            fan.name + "的专属档案 ♡"
        ),

        makeElement(

            "p",

            "",

            "记录属于你的音乐回忆"
        )
    );

    detail.appendChild(profile);


    // ==============================
    // 云端修改粉丝昵称
    // ==============================

    const rename = makeElement(

        "button",

        "back-button",

        "修改粉丝昵称"
    );

    rename.type = "button";

    rename.disabled =

        fanOperatingIds.has(fan.id);

    rename.onclick = async () => {

        if (!isAdmin) return;

        if (fanOperatingIds.has(fan.id)) {

            return;
        }


        // 自定义昵称修改弹窗

        const input = await showMusicPrompt(

            "请输入新的粉丝昵称",

            fan.name,

            {

                type: "text",

                title: "修改粉丝昵称 ♡",

                placeholder: "请输入粉丝昵称",

                confirmText: "保存昵称",

                cancelText: "取消"
            }
        );


        // 再次检查管理员权限及操作状态

        if (

            !isAdmin ||

            fanOperatingIds.has(fan.id)

        ) {

            return;
        }

        if (!input || !input.trim()) {

            return;
        }

        const name = input.trim();

        if (name === fan.name) return;


        // 验证昵称长度

        if (Array.from(name).length > 30) {

            showMusicAlert(

                "粉丝昵称不能超过30个字符。",

                "warning",

                "昵称格式错误"
            );

            return;
        }


        // 锁定操作按钮

        fanOperatingIds.add(fan.id);

        rename.disabled = true;

        deleteFan.disabled = true;

        rename.textContent = "保存中...";

        try {

            // 检查云端是否存在相同昵称

            const {

                data: existingFans,

                error: findError

            } = await supabaseClient

                .from("fans")

                .select("id")

                .eq("name", name)

                .neq("id", fan.id)

                .limit(1);

            if (findError) {

                throw findError;
            }

            if (existingFans?.length > 0) {

                throw new Error(

                    "这个粉丝昵称已经存在"
                );
            }


            // 再次检查管理员权限

            if (!isAdmin) {

                throw new Error(

                    "登录状态已失效"
                );
            }


            // 更新云端粉丝昵称

            const { data, error } =

                await supabaseClient

                    .from("fans")

                    .update({

                        name: name
                    })

                    .eq("id", fan.id)

                    .select("id")

                    .maybeSingle();

            if (error) {

                throw error;
            }

            if (!data) {

                throw new Error(

                    "粉丝不存在或没有修改权限"
                );
            }

            if (!isAdmin) return;


            // 重新加载云端数据

            await loadCloudRequests();

            console.log(

                "粉丝昵称已同步至云端 ♡"
            );

            if (isAdmin) {

                showMusicAlert(

                    "粉丝昵称已修改为：" + name,

                    "success",

                    "昵称修改成功 ♡"
                );
            }

        } catch (error) {

            console.error(

                "粉丝昵称修改失败：",

                error
            );

            if (isAdmin) {

                showMusicAlert(

                    "修改失败：" + error.message,

                    "error",

                    "昵称修改失败"
                );
            }

        } finally {

            fanOperatingIds.delete(fan.id);

            rename.disabled = false;

            deleteFan.disabled = false;

            rename.textContent =

                "修改粉丝昵称";

            if (

                isAdmin &&

                detail.isConnected &&

                detail.contains(rename) &&

                !detail.hidden

            ) {

                showFanDetail(fan.id);
            }
        }
    };

    detail.appendChild(rename);


    // ==============================
    // 云端删除粉丝
    // ==============================

    const deleteFan = makeElement(

        "button",

        "delete-button",

        "删除粉丝"
    );

    deleteFan.type = "button";

    deleteFan.style.marginLeft = "10px";

    deleteFan.disabled =

        fanOperatingIds.has(fan.id);

    deleteFan.onclick = async () => {

        if (!isAdmin) return;

        if (fanOperatingIds.has(fan.id)) {

            return;
        }


        // 自定义删除确认弹窗

        const confirmed = await showMusicConfirm(

            "确定删除粉丝「" +

            fan.name + "」吗？\n\n" +

            "该粉丝的所有点歌记录也将被删除，" +

            "且无法直接撤销。\n\n" +

            "待学歌曲及歌单中的歌曲将保留。",

            "删除粉丝档案",

            "确认删除"
        );


        // 再次检查管理员权限

        if (

            !confirmed ||

            !isAdmin ||

            fanOperatingIds.has(fan.id)

        ) {

            return;
        }


        // 锁定操作按钮

        fanOperatingIds.add(fan.id);

        deleteFan.disabled = true;

        rename.disabled = true;

        deleteFan.textContent = "删除中...";

        try {

            // 调用云端事务删除函数

            const { error } =

                await supabaseClient.rpc(

                    "delete_fan_with_requests",

                    {

                        target_fan_id: fan.id
                    }
                );

            if (error) {

                throw error;
            }

            if (!isAdmin) return;


            // 重新读取云端粉丝及点歌记录

            await loadCloudRequests();

            console.log(

                "粉丝及关联点歌记录已删除 ♡"
            );

            if (isAdmin) {

                detail.replaceChildren();

                detail.hidden = true;

                document.getElementById("fanList")
                    .hidden = false;

                document.getElementById("fanSearch")
                    .hidden = false;

                showPage("fan");

                renderFans();

                renderSongs();

                renderForgottenSongs();

                renderStatistics();

                showMusicAlert(

                    "粉丝档案及关联点歌记录已删除。",

                    "success",

                    "粉丝删除成功 ♡"
                );
            }

        } catch (error) {

            console.error(

                "粉丝删除失败：",

                error
            );

            if (isAdmin) {

                showMusicAlert(

                    "删除失败：" + error.message,

                    "error",

                    "粉丝删除失败"
                );
            }

        } finally {

            fanOperatingIds.delete(fan.id);

            deleteFan.disabled = false;

            rename.disabled = false;

            deleteFan.textContent = "删除粉丝";
        }
    };

    detail.appendChild(deleteFan);


    // ==============================
    // 获取该粉丝的全部点歌记录
    // 按照点歌日期及提交时间倒序排列
    // ==============================

    const records = requests.filter(

        r => r.fanId === fanId

    ).sort(compareRequestTime);


    // ==============================
    // 粉丝个人数据统计
    // ==============================

    const uniqueSongs = new Set(

        records.map(r => r.songId)

    ).size;

    const sungCount = records.filter(

        r => r.status === "sung"

    ).length;

    const stats = makeElement(

        "div",

        "request-stats"
    );

    const items = [

        [records.length, "累计点歌"],

        [uniqueSongs, "不同歌曲"],

        [sungCount, "已演唱"]
    ];

    items.forEach((item, index) => {

        const card = makeElement(

            "div",

            index === 1

                ? "stat pink"

                : "stat blue"
        );

        card.append(

            makeElement(

                "strong",

                "",

                item[0]
            ),

            makeElement(

                "span",

                "",

                item[1]
            )
        );

        stats.appendChild(card);
    });

    detail.appendChild(stats);


    // ==============================
    // 粉丝专属歌曲排行榜
    // ==============================

    detail.appendChild(

        makeElement(

            "h2",

            "",

            "♡ 专属歌曲排行榜"
        )
    );

    const songRanking = [...new Set(

        records.map(r => r.songId)

    )].map(id => {

        const list = records.filter(

            r => r.songId === id
        );

        return {

            song: getRequestSong(list[0]),

            count: list.length
        };

    }).sort((a, b) =>

        b.count - a.count
    );


    // 没有点歌记录时显示提示

    if (songRanking.length === 0) {

        detail.appendChild(

            makeElement(

                "div",

                "empty",

                "暂无专属歌曲排行 ♡"
            )
        );
    }

    songRanking.forEach((item, index) => {

        const card = makeElement(

            "div",

            "song-card"
        );

        card.style.marginBottom = "10px";

        const rank = makeElement(

            "div",

            "song-icon",

            String(index + 1)

                .padStart(2, "0")
        );

        const info = makeElement(

            "div",

            "song-info"
        );

        info.append(

            makeElement(

                "h3",

                "",

                item.song.name
            ),

            makeElement(

                "p",

                "",

                formatSongArtists(
                    item.song.artist
                )
            )
        );

        const count = makeElement(

            "span",

            "request-count",

            item.count + " 次"
        );

        card.append(rank, info, count);

        detail.appendChild(card);
    });


    // ==============================
    // 粉丝历史点歌记录
    // 统一使用北京时间
    // ==============================

    detail.appendChild(

        makeElement(

            "h2",

            "",

            "历史点歌记录 · " +

            records.length + " 次"
        )
    );


    // 北京时间说明

    const timeNotice = makeElement(

        "p",

        "request-date",

        "点歌时间统一采用北京时间（UTC+8）"
    );

    timeNotice.style.marginBottom = "12px";

    detail.appendChild(timeNotice);


    // 没有历史记录时显示提示

    if (records.length === 0) {

        detail.appendChild(

            makeElement(

                "div",

                "empty",

                "暂无历史点歌记录 ♡"
            )
        );
    }


    // 渲染每一条历史点歌记录

    records.forEach(record => {

        const song = getRequestSong(record);

        const item = makeElement(

            "div",

            "timeline-item"
        );


        // ==============================
        // 点歌时间
        // 精确到分钟
        // ==============================

        const requestTime = makeElement(

            "span",

            "request-date",

            getRequestDisplayTime(record)
        );

        const createdTime =

            formatBeijingDateTime(
                record.createdAt
            );

        requestTime.title =

            createdTime

                ? "记录创建时间：" +

                  createdTime +

                  "（北京时间）"

                : "历史记录仅保存了日期";


        // ==============================
        // 歌曲及原唱信息
        // ==============================

        const songName = makeElement(

            "h3",

            "",

            song.name
        );

        const songInfo = makeElement(

            "p",

            "request-date",

            formatSongArtists(song.artist) +

            " · " +

            song.style
        );


        // ==============================
        // 显示当前演唱状态
        // 仅展示，不在此处修改
        // ==============================

        const status = makeElement(

            "span",

            "request-date",

            record.status === "sung"

                ? "♡ 已演唱"

                : "♡ 待演唱"
        );

        status.style.display = "block";

        status.style.marginTop = "6px";

        item.append(

            requestTime,

            songName,

            songInfo,

            status
        );


        // 已演唱记录显示实际演唱日期

        if (

            record.status === "sung" &&

            record.sungDate

        ) {

            const sungDate = makeElement(

                "p",

                "request-date",

                "演唱日期：" + record.sungDate
            );

            item.appendChild(sungDate);
        }

        detail.appendChild(item);
    });
}

// ==============================
// 19. 待学歌曲数据及云端存储
// ==============================

let learningSongs = [];

let currentLearnSource = "all";

let editingLearnId = null;

function saveLearningSongs() {
    // 后续接入 Supabase 云端保存
}
// ==============================
// 20. 打开待学歌曲弹窗
// ==============================

const learnDialog =
    document.getElementById("learnDialog");

let learningSaving = false;


// ==============================
// 添加额外原唱歌手输入框
// ==============================

function addLearnArtistInput(value = "") {

    const container =
        document.getElementById("extraLearnArtists");

    const row =
        document.createElement("div");

    row.className = "song-artist-row";

    const input =
        document.createElement("input");

    input.type = "text";

    input.className = "extra-learn-artist";

    input.placeholder = "输入或选择其他歌手";

    input.value = value;

    input.autocomplete = "off";

    // 支持已有歌手自动补全

    input.setAttribute(
        "list",
        "artistNames"
    );

    // 删除额外歌手按钮

    const removeButton =
        document.createElement("button");

    removeButton.type = "button";

    removeButton.className = "remove-artist-button";

    removeButton.textContent = "×";

    removeButton.setAttribute(
        "aria-label",
        "删除此歌手"
    );

    removeButton.onclick = () => {

        if (learningSaving) return;

        row.remove();
    };

    row.appendChild(input);

    row.appendChild(removeButton);

    container.appendChild(row);

    return input;
}


// ==============================
// 初始化原唱歌手输入框
// ==============================

function renderLearnArtistInputs(artist = "") {

    const container =
        document.getElementById("extraLearnArtists");

    // 清除上一次的额外歌手

    container.replaceChildren();

    // 自动识别多位原唱歌手

    const artistNames =
        getSongArtists(artist);

    document.getElementById("learnArtist")
        .value = artistNames[0] || "";

    // 显示其余原唱歌手

    artistNames.slice(1).forEach(name => {

        addLearnArtistInput(name);
    });
}


// ==============================
// 获取全部原唱歌手
// ==============================

function collectLearnArtists() {

    const artistValues = [

        document.getElementById("learnArtist")
            .value,

        ...Array.from(

            document.querySelectorAll(
                "#extraLearnArtists .extra-learn-artist"
            )

        ).map(input => input.value)
    ];

    return formatSongArtists(

        artistValues.join(" / ")
    );
}


// ==============================
// 添加原唱歌手按钮
// ==============================

document.getElementById("addLearnArtistButton")
    .onclick = () => {

        if (!isAdmin || learningSaving) {

            return;
        }

        const input = addLearnArtistInput();

        input.focus();
    };


// ==============================
// 打开待学歌曲弹窗
// ==============================

function openLearnDialog(id = null) {

    // 检查管理员权限

    if (!isAdmin) {

        showMusicAlert("仅管理员可以管理待学歌曲");

        return;
    }

    if (learningSaving) return;

    const song = id === null

        ? null

        : learningSongs.find(s => s.id === id);

    if (id !== null && !song) {

        showMusicAlert("该待学歌曲不存在");

        return;
    }

    editingLearnId = id;

    document.getElementById("learnForm")
        .reset();


    // ==============================
    // 初始化弹窗
    // ==============================

    document.getElementById("learnDialogTitle")
        .textContent = "☆ 添加待学歌";

    document.getElementById("learnDate")
        .value = todayDate();

    document.getElementById("learnSource")
        .value = "fan";

    document.getElementById("learnFanGroup")
        .hidden = false;

    document.getElementById("learnFan")
        .required = true;

    document.getElementById("learnStatus")
        .value = "pending";


    // 初始化单人或多人原唱输入框

    renderLearnArtistInputs(

        song ? song.artist : ""
    );


    // ==============================
    // 加载云端粉丝名单
    // ==============================

    const fanNamesList =
        document.getElementById("fanNames");

    fanNamesList.replaceChildren();

    fans.forEach(fan => {

        const option =
            document.createElement("option");

        option.value = fan.name;

        fanNamesList.appendChild(option);
    });


    // ==============================
    // 自动加载独立歌手名单
    // ==============================

    const artistNamesList =
        document.getElementById("artistNames");

    artistNamesList.replaceChildren();

    const allArtists = [...new Set([

        ...songs.flatMap(song =>

            getSongArtists(song.artist)
        ),

        ...learningSongs.flatMap(song =>

            getSongArtists(song.artist)
        )

    ])].filter(Boolean);


    // 按名称排序

    allArtists.sort((a, b) =>

        a.localeCompare(b, "zh-CN")
    );


    // 生成歌手自动补全选项

    allArtists.forEach(artist => {

        const option =
            document.createElement("option");

        option.value = artist;

        artistNamesList.appendChild(option);
    });


    // ==============================
    // 编辑时读取原来的歌曲信息
    // ==============================

    if (song) {

        document.getElementById("learnDialogTitle")
            .textContent = "☆ 编辑待学歌曲";

        document.getElementById("learnName")
            .value = song.name;

        document.getElementById("learnSource")
            .value = song.source;

        document.getElementById("learnFanGroup")
            .hidden = song.source !== "fan";

        document.getElementById("learnFan")
            .required = song.source === "fan";


        // 读取关联粉丝

        const linkedFan = fans.find(

            f => f.id === song.fanId
        );

        document.getElementById("learnFan")
            .value = linkedFan

                ? linkedFan.name

                : "";


        // 读取添加日期

        document.getElementById("learnDate")
            .value = song.date;


        // 读取学习进度

        document.getElementById("learnStatus")
            .value = song.status;


        // 读取备注

        document.getElementById("learnNote")
            .value = song.note || "";
    }


    // ==============================
    // 读取已经保存的学会日期
    // ==============================

    document.getElementById("learnCompletedDate")
        .value = song

            ? (song.completedDate || "")

            : "";

    updateLearnCompletedDate();

    learnDialog.showModal();
}


// ==============================
// 添加待学歌曲按钮
// ==============================

document.getElementById("addLearnButton")
    .onclick = () => openLearnDialog();


// ==============================
// 取消按钮
// ==============================

document.getElementById("cancelLearn")
    .onclick = () => {

        if (!learningSaving) {

            learnDialog.close();
        }
    };


// ==============================
// 防止保存过程中按 ESC 关闭弹窗
// ==============================

learnDialog.addEventListener("cancel", event => {

    if (learningSaving) {

        event.preventDefault();
    }
});


// ==============================
// 切换待学歌曲来源
// ==============================

document.getElementById("learnSource")
    .addEventListener("change", event => {

        const isFan =
            event.target.value === "fan";

        document.getElementById("learnFanGroup")
            .hidden = !isFan;

        document.getElementById("learnFan")
            .required = isFan;

        if (!isFan) {

            document.getElementById("learnFan")
                .value = "";
        }
    });
  // ==============================
// 21. 保存待学歌曲
// ==============================

document.getElementById("learnForm")
    .addEventListener("submit", async event => {

        event.preventDefault();

        // 检查管理员权限

        if (!isAdmin) {

            showMusicAlert("仅管理员可以管理待学歌曲");

            return;
        }

        // 防止重复提交

        if (learningSaving) return;


        // ==============================
        // 获取歌曲信息
        // ==============================

        const name = document

            .getElementById("learnName")

            .value.trim();


        // 获取全部原唱歌手

        const artist = collectLearnArtists();


        // 获取歌曲来源

        const source = document

            .getElementById("learnSource")

            .value;


        // 获取推荐粉丝

        const fanName = document

            .getElementById("learnFan")

            .value.trim();


        // 获取添加日期

        const date = document

            .getElementById("learnDate")

            .value;


        // 获取学习进度

        const status = document

            .getElementById("learnStatus")

            .value;


        // 获取歌曲备注

        const note = document

            .getElementById("learnNote")

            .value.trim();


        // 获取学会日期

        const completedDate = status === "completed"

            ? document.getElementById(
                "learnCompletedDate"
            ).value

            : null;


        const targetId = editingLearnId;


        // ==============================
        // 验证歌曲信息
        // ==============================

        if (!name || !artist || !date) {

            showMusicAlert(
                "请填写歌名、至少一位原唱歌手及添加日期"
            );

            return;
        }

        if (source === "fan" && !fanName) {

            showMusicAlert("请选择或输入推荐粉丝");

            return;
        }

        if (status === "completed" && !completedDate) {

            showMusicAlert("请选择学会日期");

            return;
        }


        // ==============================
        // 设置保存按钮状态
        // ==============================

        const submitButton = document

            .getElementById("learnForm")

            .querySelector(
                'button[type="submit"]'
            );

        const originalText =
            submitButton?.textContent;

        learningSaving = true;

        if (submitButton) {

            submitButton.disabled = true;

            submitButton.textContent = "保存中...";
        }

        try {

            let fanId = null;


            // ==============================
            // 查找或创建云端粉丝档案
            // ==============================

            if (source === "fan") {

                const {

                    data: existingFans,

                    error: findError

                } = await supabaseClient

                    .from("fans")

                    .select("id, name")

                    .eq("name", fanName)

                    .order("created_at", {

                        ascending: true
                    })

                    .limit(1);

                if (findError) {

                    throw findError;
                }

                if (!isAdmin) {

                    throw new Error(
                        "登录状态已失效"
                    );
                }

                let fan = existingFans?.[0];

                if (!fan) {

                    const { data, error } =

                        await supabaseClient

                            .from("fans")

                            .insert({

                                id: Date.now(),

                                name: fanName,

                                created_at:

                                    new Date()
                                        .toISOString()
                            })

                            .select("id, name")

                            .single();

                    if (error) {

                        throw error;
                    }

                    fan = data;
                }

                fanId = fan.id;
            }


            // 再次检查管理员权限

            if (!isAdmin) {

                throw new Error("登录状态已失效");
            }


            // ==============================
            // 整理待学歌曲数据
            // ==============================

            const payload = {

                name: name,

                // 保存全部原唱歌手

                artist: artist,

                source: source,

                fan_id: fanId,

                date: date,

                status: status,

                note: note,

                completed_date: completedDate
            };


            // ==============================
            // 新增云端待学歌曲
            // ==============================

            if (targetId === null) {

                const { error } =

                    await supabaseClient

                        .from("learning_songs")

                        .insert({

                            id: Date.now(),

                            ...payload
                        });

                if (error) {

                    throw error;
                }

            } else {


                // ==============================
                // 编辑云端待学歌曲
                // ==============================

                const { data, error } =

                    await supabaseClient

                        .from("learning_songs")

                        .update(payload)

                        .eq("id", targetId)

                        .select("id")

                        .maybeSingle();

                if (error) {

                    throw error;
                }

                if (!data) {

                    throw new Error(

                        "歌曲不存在或没有编辑权限"
                    );
                }
            }


            // ==============================
            // 关闭弹窗
            // ==============================

            learnDialog.close();


            // ==============================
            // 重新加载云端数据
            // ==============================

            await loadCloudRequests();

            await loadCloudLearningSongs();

            console.log(

                "待学歌曲已保存至云端 ♡"
            );

            if (isAdmin) {

               showMusicAlert(
    "待学歌曲已保存至音乐手记",
    "success",
    "保存成功 ♡"
);
            }

        } catch (error) {

            console.error(

                "待学歌曲保存失败：",

                error
            );

            showMusicAlert(

                "保存失败：" + error.message
            );

            if (isAdmin) {

                await loadCloudRequests();
            }

        } finally {

            learningSaving = false;

            if (submitButton) {

                submitButton.disabled = false;

                submitButton.textContent =
                    originalText;
            }
        }
    });

// ==============================
// 22. 显示待学歌曲列表
// ==============================

const learningOperatingIds = new Set();


// ==============================
// 判断是否为相同原唱歌手组合
// ==============================

function hasSameSongArtists(first, second) {

    const firstArtists = [...new Set(

        getSongArtists(first).map(

            artist => artist.toLowerCase()
        )

    )].sort();

    const secondArtists = [...new Set(

        getSongArtists(second).map(

            artist => artist.toLowerCase()
        )

    )].sort();

    return (

        firstArtists.length === secondArtists.length &&

        firstArtists.every(

            (artist, index) =>

                artist === secondArtists[index]
        )
    );
}


// ==============================
// 云端更新学习状态
// ==============================

async function updateCloudLearningStatus(
    song,
    newStatus
) {

    if (!isAdmin) {

        showMusicAlert("仅管理员可以修改学习状态");

        return;
    }

    if (learningOperatingIds.has(song.id)) {

        return;
    }

    learningOperatingIds.add(song.id);

    const completedDate =
        newStatus === "completed"

            ? (song.completedDate || todayDate())

            : null;

    renderLearningSongs();

    try {

        const { data, error } =

            await supabaseClient

                .from("learning_songs")

                .update({

                    status: newStatus,

                    completed_date: completedDate
                })

                .eq("id", song.id)

                .select("id")

                .maybeSingle();

        if (error) {

            throw error;
        }

        if (!data) {

            throw new Error(

                "歌曲不存在或没有修改权限"
            );
        }

        if (isAdmin) {

            const currentSong =
                learningSongs.find(

                    s => s.id === song.id
                );

            if (currentSong) {

                currentSong.status = newStatus;

                currentSong.completedDate =
                    completedDate;
            }
        }

        console.log(

            "学习进度已同步至云端 ♡"
        );

    } catch (error) {

        console.error(

            "学习状态更新失败：",

            error
        );

        showMusicAlert("更新失败：" + error.message);

    } finally {

        learningOperatingIds.delete(song.id);

        renderLearningSongs();
    }
}


// ==============================
// 渲染待学歌曲列表
// ==============================

function renderLearningSongs() {

    const container =
        document.getElementById("learnList");

    container.replaceChildren();


    // ==============================
    // 更新待学歌曲数量统计
    // ==============================

    document.getElementById("learnPending")
        .textContent = isAdmin

            ? learningSongs.filter(

                s => s.status === "pending"

            ).length

            : 0;

    document.getElementById("learnProgress")
        .textContent = isAdmin

            ? learningSongs.filter(

                s => s.status === "learning"

            ).length

            : 0;

    document.getElementById("learnCompleted")
        .textContent = isAdmin

            ? learningSongs.filter(

                s => s.status === "completed"

            ).length

            : 0;

    document.getElementById("learnCount")
        .textContent = isAdmin

            ? learningSongs.filter(

                s => s.status !== "completed"

            ).length

            : 0;


    // ==============================
    // 游客不显示待学歌曲
    // ==============================

    if (!isAdmin) return;

    if (learningSongs.length === 0) {

        container.appendChild(

            makeElement(

                "div",

                "empty",

                "暂无待学歌曲 ♡"
            )
        );

        return;
    }


    // ==============================
    // 待学歌曲来源分类
    // ==============================

    const groups = [

        ["fan", "♡ 粉丝让学"],

        ["self", "☆ 自己想学"]
    ];

    const keyword = document

        .getElementById("learnSearch")

        .value.trim().toLowerCase();

    groups.forEach(group => {

        const list = learningSongs.filter(s => {

            const fanName = s.fanId

                ? getFanName(s.fanId)

                : "";


            // 获取所有原唱歌手

            const artistNames =
                getSongArtists(s.artist);


            // ==============================
            // 支持多位原唱独立搜索
            // ==============================

            const matchesSearch =

                s.name.toLowerCase()
                    .includes(keyword) ||

                artistNames.some(artist =>

                    artist.toLowerCase()
                        .includes(keyword)

                ) ||

                formatSongArtists(s.artist)
                    .toLowerCase()
                    .includes(keyword) ||

                fanName.toLowerCase()
                    .includes(keyword);


            // 歌曲来源筛选

            const matchesSource =

                currentLearnSource === "all" ||

                s.source === currentLearnSource;


            return (

                s.source === group[0] &&

                matchesSource &&

                matchesSearch
            );
        });

        if (list.length === 0) return;

        container.appendChild(

            makeElement("h2", "", group[1])
        );

        list.forEach(song => {

            const card = makeElement(

                "div",

                "request-card"
            );

            const header = makeElement(

                "div",

                "request-header"
            );

            const info = makeElement("div");


            // ==============================
            // 显示歌名及全部原唱歌手
            // ==============================

            info.append(

                makeElement(

                    "h3",

                    "",

                    song.name
                ),

                makeElement(

                    "p",

                    "",

                    formatSongArtists(song.artist)
                )
            );


            // ==============================
            // 学习状态按钮
            // ==============================

            const statusNames = {

                pending: "待学习",

                learning: "学习中",

                completed: "已学会"
            };

            const status = makeElement(

                "button",

                "status-button",

                statusNames[song.status]
            );

            status.type = "button";

            status.disabled =

                learningOperatingIds.has(song.id);

            if (song.status === "completed") {

                status.classList.add("sung");
            }


            // 点击切换学习进度

            status.onclick = () => {

                const nextStatus = {

                    pending: "learning",

                    learning: "completed",

                    completed: "pending"
                };

                updateCloudLearningStatus(

                    song,

                    nextStatus[song.status]
                );
            };


            // ==============================
            // 编辑待学歌曲
            // ==============================

            const edit = makeElement(

                "button",

                "edit-button",

                "编辑"
            );

            edit.type = "button";

            edit.disabled =

                learningOperatingIds.has(song.id);

            edit.onclick = () => {

                openLearnDialog(song.id);
            };


            // ==============================
            // 一键标记已学会
            // ==============================

            const complete = makeElement(

                "button",

                "edit-button",

                "✓ 已学会"
            );

            complete.type = "button";

            complete.disabled =

                song.status === "completed" ||

                learningOperatingIds.has(song.id);

            complete.onclick = () => {

                updateCloudLearningStatus(

                    song,

                    "completed"
                );
            };


            // 编辑按钮放在右上角

            header.append(info, edit);


            // 学习状态按钮放在底部

            const statusRow = makeElement(

                "div",

                "learn-status-row"
            );

            status.classList.add("learn-status");

            complete.classList.add("learn-complete");

            statusRow.append(status, complete);


            // ==============================
            // 已学会歌曲加入正式歌单
            // ==============================

            if (song.status === "completed") {

                const transfer = makeElement(

                    "button",

                    "add-button",

                    "＋ 加入歌单"
                );

                transfer.type = "button";

                transfer.disabled =

                    learningOperatingIds.has(song.id);

                transfer.onclick = () => {

                    if (!isAdmin || songSaving) {

                        return;
                    }


                    // ==============================
                    // 检查是否已经存在于正式歌单
                    // 忽略歌手顺序及英文大小写
                    // ==============================

                    const exists = songs.some(s =>

                        s.name.trim().toLowerCase() ===

                        song.name.trim().toLowerCase() &&

                        hasSameSongArtists(

                            s.artist,

                            song.artist
                        )
                    );

                    if (exists) {

                        showMusicAlert(

                            "这首歌曲已经在正式歌单中"
                        );

                        return;
                    }


                    // 打开正式歌单添加弹窗

                    openSongDialog(null);

                    if (!songDialog.open) return;


                    // 自动填写歌曲名称

                    document.getElementById("songName")
                        .value = song.name;


                    // ==============================
                    // 自动填充全部原唱歌手
                    // 生成对应数量的输入框
                    // ==============================

                    renderSongArtistInputs(

                        song.artist
                    );
                };

                card.appendChild(transfer);
            }

            card.appendChild(header);


            // ==============================
            // 显示推荐粉丝
            // ==============================

            if (song.source === "fan") {

                const fanText = song.fanId

                    ? "♡ " +

                        getFanName(song.fanId) +

                        " 推荐"

                    : "♡ 原推荐粉丝已解除关联";

                card.appendChild(

                    makeElement(

                        "p",

                        "fan-link",

                        fanText
                    )
                );
            }


            // ==============================
            // 显示添加日期
            // ==============================

            card.appendChild(

                makeElement(

                    "p",

                    "request-date",

                    "添加日期：" + song.date
                )
            );


            // ==============================
            // 显示学会日期
            // ==============================

            if (song.status === "completed") {

                card.appendChild(

                    makeElement(

                        "p",

                        "request-date",

                        "学会日期：" +

                        (song.completedDate || "未记录")
                    )
                );
            }


            // ==============================
            // 显示备注
            // ==============================

            if (song.note) {

                card.appendChild(

                    makeElement(

                        "p",

                        "request-date",

                        "备注：" + song.note
                    )
                );
            }

            card.appendChild(statusRow);

            container.appendChild(card);
        });
    });


    // ==============================
    // 搜索结果为空
    // ==============================

    if (container.children.length === 0) {

        container.appendChild(

            makeElement(

                "div",

                "empty",

                "没有找到符合条件的待学歌曲 ♡"
            )
        );
    }
}


// ==============================
// 初始化待学歌曲列表
// ==============================

renderLearningSongs();


// ==============================
// 待学歌曲实时搜索
// ==============================

document.getElementById("learnSearch")

    .addEventListener(

        "input",

        renderLearningSongs
    );
    // ==============================
// 23. 待学歌曲分类切换
// ==============================

document.querySelectorAll("#learnCategories button")
    .forEach(button => {

        button.addEventListener("click", () => {

            currentLearnSource = button.dataset.source;

            document.querySelectorAll("#learnCategories button")
                .forEach(item => {
                    item.classList.remove("selected");
                });

            button.classList.add("selected");

            renderLearningSongs();
        });
    });
    // 学会日期显示控制

function updateLearnCompletedDate() {

    const status = document
        .getElementById("learnStatus").value;

    const dateGroup = document
        .getElementById("learnCompletedDateGroup");

    const dateInput = document
        .getElementById("learnCompletedDate");

    dateGroup.hidden = status !== "completed";

    if (status === "completed" && !dateInput.value) {

        dateInput.value = todayDate();
    }
}

document.getElementById("learnStatus")
    .addEventListener("change", updateLearnCompletedDate);
 
  // ==============================
// 24. 个人头像上传、保护与云端保存
// ==============================

const profileAvatar =
    document.getElementById("profileAvatar");

const avatarInput =
    document.getElementById("avatarInput");

let avatarSaving = false;


// ==============================
// 获取所有页面的头像容器
// ==============================

function getAvatarContainers() {

    return [

        document.getElementById("profileAvatar"),

        document.querySelector(".header .avatar"),

        document.querySelector(".desktop-logo")

    ].filter(Boolean);
}


// ==============================
// 设置头像防保存保护
// ==============================

function protectAvatar(avatar) {

    if (!avatar) return;


    // 防止重复绑定保护事件

    if (avatar.dataset.avatarProtected === "true") {

        return;
    }

    avatar.dataset.avatarProtected = "true";


    // 禁止游客右键保存头像

    avatar.addEventListener("contextmenu", event => {

        if (!isAdmin) {

            event.preventDefault();

            event.stopPropagation();
        }
    });


    // 禁止游客拖拽头像

    avatar.addEventListener("dragstart", event => {

        if (!isAdmin) {

            event.preventDefault();

            event.stopPropagation();
        }
    });


    // 禁止游客选中头像

    avatar.addEventListener("selectstart", event => {

        if (!isAdmin) {

            event.preventDefault();
        }
    });
}


// ==============================
// 显示头像并同步所有页面
// ==============================

function displayAvatar(url) {

    const avatars = getAvatarContainers();

    avatars.forEach(avatar => {

        avatar.replaceChildren();


        // 设置头像保护

        protectAvatar(avatar);


        // 没有头像时显示默认图标

        if (!url) {

            avatar.textContent = "♫";

            return;
        }


        const img = document.createElement("img");

        img.src = url;

        img.alt = "个人头像";

        img.style.width = "100%";

        img.style.height = "100%";

        img.style.objectFit = "cover";

        img.style.borderRadius = "50%";


        // 设置图片拖拽权限

        img.draggable = isAdmin;


        // 游客无法直接操作头像图片

        img.style.pointerEvents =

            isAdmin ? "auto" : "none";


        // 禁止游客选中图片

        img.style.userSelect =

            isAdmin ? "auto" : "none";

        img.style.webkitUserSelect =

            isAdmin ? "auto" : "none";


        // 禁止手机长按图片菜单

        img.style.webkitTouchCallout =

            isAdmin ? "default" : "none";


        // 禁止游客拖动图片

        img.style.webkitUserDrag =

            isAdmin ? "auto" : "none";


        avatar.appendChild(img);
    });


    // 同步当前头像操作权限

    updateAvatarPermission();
}


// ==============================
// 更新头像设置权限
// ==============================

function updateAvatarPermission() {

    const avatars = getAvatarContainers();


    avatars.forEach(avatar => {

        // 确保所有头像都受到保护

        protectAvatar(avatar);


        // 游客禁止长按菜单

        avatar.style.webkitTouchCallout =

            isAdmin ? "default" : "none";


        // 游客禁止选择头像

        avatar.style.userSelect =

            isAdmin ? "auto" : "none";

        avatar.style.webkitUserSelect =

            isAdmin ? "auto" : "none";


        // 更新头像图片权限

        const img = avatar.querySelector("img");

        if (img) {

            img.draggable = isAdmin;

            img.style.pointerEvents =

                isAdmin ? "auto" : "none";

            img.style.userSelect =

                isAdmin ? "auto" : "none";

            img.style.webkitUserSelect =

                isAdmin ? "auto" : "none";

            img.style.webkitTouchCallout =

                isAdmin ? "default" : "none";

            img.style.webkitUserDrag =

                isAdmin ? "auto" : "none";
        }
    });


    // 管理员可以点击更换头像

    profileAvatar.style.cursor =

        isAdmin ? "pointer" : "default";

    profileAvatar.title =

        isAdmin ? "点击更换头像" : "";


    // 禁止游客选择上传图片

    avatarInput.disabled = !isAdmin;

    if (!isAdmin) {

        avatarInput.value = "";
    }
}


// ==============================
// 监听管理员登录状态
// ==============================

const avatarPermissionObserver =
    new MutationObserver(() => {

        updateAvatarPermission();
    });

avatarPermissionObserver.observe(

    document.getElementById("accountStatus"),

    {
        childList: true,

        characterData: true,

        subtree: true
    }
);

updateAvatarPermission();


// ==============================
// 点击头像选择图片
// ==============================

profileAvatar.onclick = () => {

    // 仅管理员可以更换头像

    if (!isAdmin) return;

    if (avatarSaving) return;

    avatarInput.value = "";

    avatarInput.click();
};


// ==============================
// 压缩头像图片
// ==============================

function compressAvatar(file) {

    return new Promise((resolve, reject) => {

        const reader = new FileReader();

        reader.onerror = () => {

            reject(new Error("图片读取失败"));
        };

        reader.onload = () => {

            const img = new Image();

            img.onerror = () => {

                reject(new Error("无法识别该图片"));
            };

            img.onload = () => {

                try {

                    const canvas =
                        document.createElement("canvas");

                    // 最大头像尺寸

                    const maxSize = 500;

                    const scale = Math.min(

                        maxSize / img.width,

                        maxSize / img.height,

                        1
                    );

                    canvas.width = Math.max(

                        1,

                        Math.round(img.width * scale)
                    );

                    canvas.height = Math.max(

                        1,

                        Math.round(img.height * scale)
                    );

                    const ctx =
                        canvas.getContext("2d");

                    if (!ctx) {

                        throw new Error("图片处理失败");
                    }


                    // 保留透明背景

                    ctx.clearRect(

                        0,

                        0,

                        canvas.width,

                        canvas.height
                    );

                    ctx.drawImage(

                        img,

                        0,

                        0,

                        canvas.width,

                        canvas.height
                    );


                    // 转换为压缩后的图片

                    resolve(

                        canvas.toDataURL(

                            "image/webp",

                            0.85
                        )
                    );

                } catch (error) {

                    reject(error);
                }
            };

            img.src = reader.result;
        };

        reader.readAsDataURL(file);
    });
}


// ==============================
// 上传并保存云端头像
// ==============================

avatarInput.addEventListener("change", async () => {

    // 检查管理员权限

    if (!isAdmin) {

        avatarInput.value = "";

        return;
    }

    if (avatarSaving) return;

    const file = avatarInput.files[0];

    if (!file) return;


    // ==============================
    // 检查图片格式
    // ==============================

    const allowedTypes = [

        "image/jpeg",

        "image/png",

        "image/webp",

        "image/gif"
    ];

    if (!allowedTypes.includes(file.type)) {

        showMusicAlert(

            "请选择 JPG、PNG、WEBP 或 GIF 格式的图片",

            "warning"
        );

        avatarInput.value = "";

        return;
    }


    // 限制原始图片大小

    if (file.size > 10 * 1024 * 1024) {

        showMusicAlert(

            "请选择不超过 10MB 的图片",

            "warning"
        );

        avatarInput.value = "";

        return;
    }


    // 防止重复上传

    avatarSaving = true;

    const originalOpacity =
        profileAvatar.style.opacity;

    profileAvatar.style.opacity = "0.5";

    try {

        // 获取当前登录账号

        const {

            data: userData,

            error: userError

        } = await supabaseClient.auth.getUser();

        if (userError) {

            throw userError;
        }

        const adminUser = userData.user;

        if (!isAdmin || !adminUser) {

            throw new Error("登录状态已失效");
        }

        const adminUserId = adminUser.id;


        // 自动压缩头像

        const avatarUrl =
            await compressAvatar(file);


        // 再次检查管理员权限

        const {

            data: currentUserData,

            error: currentUserError

        } = await supabaseClient.auth.getUser();

        if (currentUserError) {

            throw currentUserError;
        }

        if (

            !isAdmin ||

            currentUserData.user?.id !== adminUserId ||

            !(await checkAdminIdentity(
                currentUserData.user
            ))

        ) {

            throw new Error("管理员权限已失效");
        }

        if (!isAdmin) {

            throw new Error("登录状态已失效");
        }


        // 保存时间

        const updatedAt =
            new Date().toISOString();


        // ==============================
        // 保存头像至 Supabase
        // ==============================

        const { data, error } =
            await supabaseClient

                .from("music_settings")

                .update({

                    avatar: avatarUrl,

                    updated_at: updatedAt
                })

                .eq("id", 1)

                .select("id, avatar, updated_at")

                .maybeSingle();

        if (error) {

            throw error;
        }

        if (!data) {

            throw new Error(

                "没有修改权限或网站配置不存在"
            );
        }


        // ==============================
        // 同步网页内存中的头像配置
        // ==============================

        // 使尚未完成的旧配置读取失效

        settingsLoadVersion++;

        musicSettings.avatar = data.avatar;

        musicSettings.updatedAt = data.updated_at;


        // 更新所有页面的头像

        displayAvatar(musicSettings.avatar);

        console.log(

            "头像已同步至云端 ♡"
        );


        // 仅管理员显示保存成功提示

        if (isAdmin) {

            showMusicAlert(

                "头像已保存至云端，并同步至所有页面。",

                "success",

                "头像保存成功 ♡"
            );
        }

    } catch (error) {

        console.error(

            "头像保存失败：",

            error
        );

        if (isAdmin) {

            showMusicAlert(

                "头像保存失败：" + error.message,

                "error",

                "头像保存失败"
            );
        }

    } finally {

        avatarSaving = false;

        profileAvatar.style.opacity =
            originalOpacity;

        avatarInput.value = "";

        updateAvatarPermission();
    }
});

// ==============================
// 25. 编辑个人资料
// ==============================

// 网站公开资料默认配置

// 网站公开资料默认配置

let musicSettings = {

    profileName: "SL.蔚娅Octavia",

    musicTitle: "SL.蔚娅Octavia的音乐手记",

    profileBio: "记录每一首歌与每一份陪伴",

    avatar: null,

    theme: "bluepink"
};

const profileDialog =
    document.getElementById("profileDialog");

let profileSaving = false;


// ==============================
// 打开编辑资料弹窗
// ==============================

document.getElementById("editProfileButton")
    .onclick = () => {

        // 检查管理员权限

        if (!isAdmin) {

            showMusicAlert("仅管理员可以修改个人资料");

            return;
        }

        if (profileSaving) return;

        // 读取当前网站资料

        document.getElementById("editProfileName")
            .value = musicSettings.profileName;

        document.getElementById("editMusicTitle")
            .value = musicSettings.musicTitle;

        document.getElementById("editProfileBio")
            .value = musicSettings.profileBio;

        profileDialog.showModal();
    };


// ==============================
// 取消编辑
// ==============================

document.getElementById("cancelProfile")
    .onclick = () => {

        if (!profileSaving) {

            profileDialog.close();
        }
    };

// 防止保存过程中按 ESC 关闭弹窗

profileDialog.addEventListener("cancel", event => {

    if (profileSaving) {

        event.preventDefault();
    }
});


// ==============================
// 26. 保存个人资料
// ==============================

document.getElementById("profileForm")
    .addEventListener("submit", async event => {

        event.preventDefault();

        // 检查管理员权限

        if (!isAdmin) {

            showMusicAlert("仅管理员可以修改个人资料");

            return;
        }

        // 防止重复提交

        if (profileSaving) return;

        const name = document
            .getElementById("editProfileName")
            .value.trim();

        const title = document
            .getElementById("editMusicTitle")
            .value.trim();

        const bio = document
            .getElementById("editProfileBio")
            .value.trim();

        if (!name || !title) {

            showMusicAlert("昵称和歌单名称不能为空");

            return;
        }

        const submitButton = document
            .getElementById("profileForm")
            .querySelector('button[type="submit"]');

        const originalText =
            submitButton?.textContent;

        profileSaving = true;

        if (submitButton) {

            submitButton.disabled = true;

            submitButton.textContent = "保存中...";
        }

        try {

            // 保存个人资料至 Supabase

            const { data, error } =
                await supabaseClient
                    .from("music_settings")
                    .update({

                        profile_name: name,

                        music_title: title,

                        profile_bio: bio,

                        updated_at:
                            new Date().toISOString()
                    })
                    .eq("id", 1)
                    .select("id")
                    .maybeSingle();

            if (error) {

                throw error;
            }

            if (!data) {

                throw new Error(
                    "没有修改权限或网站配置不存在"
                );
            }

            // 云端保存成功后更新当前资料

            musicSettings.profileName = name;

            musicSettings.musicTitle = title;

            musicSettings.profileBio = bio;

            // 刷新所有个人资料

            renderProfile();

            profileDialog.close();

            console.log(
                "个人资料已同步至云端 ♡"
            );

            showMusicAlert("个人资料保存成功 ♡");

        } catch (error) {

            console.error(
                "个人资料保存失败：",
                error
            );

            showMusicAlert(
                "保存失败：" + error.message
            );

        } finally {

            profileSaving = false;

            if (submitButton) {

                submitButton.disabled = false;

                submitButton.textContent =
                    originalText;
            }
        }
    });


// ==============================
// 同步显示个人资料
// ==============================

function renderProfile() {

    // 个人昵称

    document.getElementById("profileName")
        .textContent =
            musicSettings.profileName;

    // 个人简介

    document.getElementById("profileBio")
        .textContent =
            musicSettings.profileBio;

    // ==============================
    // 同步个人中心数据统计
    // ==============================

    document.getElementById("profileSongCount")
        .textContent = songs.length;

    document.getElementById("profileRequestCount")
        .textContent = isAdmin
            ? requests.length
            : 0;

    document.getElementById("profileFanCount")
        .textContent = isAdmin
            ? fans.length
            : 0;

    // ==============================
    // 同步首页歌单名称
    // ==============================

    const title =
        musicSettings.musicTitle;

    document.getElementById("homeMusicTitle")
        .textContent = title + " ♡";

    // 同步首页个人简介

    const homeBio =
        document.querySelector(".header .profile p");

    if (homeBio) {

        homeBio.textContent =
            musicSettings.profileBio;
    }

    // ==============================
    // 同步电脑端侧边栏
    // ==============================

    const desktopTitle =
        document.querySelector(".desktop-brand h2");

    if (desktopTitle) {

        desktopTitle.textContent = title;
    }

    const desktopBio =
        document.querySelector(".desktop-brand p");

    if (desktopBio) {

        desktopBio.textContent =
            musicSettings.profileBio;
    }

    // 同步浏览器标签页名称

    document.title = title;
}


// 初始化个人资料

renderProfile();

// ==============================
// 27. 个性化主题配色
// ==============================

// 九套马卡龙主题五色循环配色

const themePalettes = {

    // 01. 薄荷青

    bluepink: [
        "#E6F1EB", "#E3F2F2", "#DAF2F4",
        "#D3F0F0", "#CCF1F1"
    ],

    // 02. 奶油杏

    reed: [
        "#F5F1DC", "#ECF1D4", "#F2EAD7",
        "#F0E9CE", "#ECE0C7"
    ],

    // 03. 雾霭紫

    mountain: [
        "#E5E7ED", "#DEE4EF", "#D9E1F1",
        "#D4DDEF", "#D0DCF3"
    ],

    // 04. 香草黄

    peachwater: [
        "#F8F4EA", "#F6EFDD", "#F2EDD2",
        "#F2EBCA", "#F3ECC4"
    ],

    // 05. 晴空蓝

    mist: [
        "#DAE8F0", "#CCE2ED", "#C6E1F1",
        "#BEDFEF", "#A8CFE7"
    ],

    // 06. 樱花粉

    ceramic: [
        "#F3E5E8", "#F1DADD", "#F1D6D6",
        "#EFCDCF", "#EFCACA"
    ],

    // 07. 抹茶绿

    tea: [
        "#EDEFE0", "#E8EBCE", "#E5DDC6",
        "#D9D7BC", "#C3D4BD"
    ],

    // 08. 海盐蓝

    embroidery: [
        "#DAE5F1", "#CCE4EF", "#C6DFE4",
        "#BCD0DD", "#B2D6DF"
    ],

    // 09. 莫兰迪

    apricot: [
        "#EAE4CE", "#D0DDC8", "#B7CFDB",
        "#D3D5BA", "#A9BAC5"
    ]
};


// ==============================
// 各主题深色文字
// ==============================

const themeTextColors = {

    bluepink: "#365E5D",

    reed: "#685C45",

    mountain: "#4D5873",

    peachwater: "#6D603D",

    mist: "#365D78",

    ceramic: "#80545D",

    tea: "#53644B",

    embroidery: "#416471",

    apricot: "#505F63"
};


// 当前显示的主题

let currentMusicTheme = "bluepink";

let themeSaving = false;


// ==============================
// 检查主题是否有效
// ==============================

function isValidMusicTheme(themeName) {

    return Object.prototype.hasOwnProperty.call(
        themePalettes,
        themeName
    );
}


// ==============================
// 应用主题
// ==============================

function applyMusicTheme(themeName) {

    if (!isValidMusicTheme(themeName)) {

        themeName = "bluepink";
    }

    currentMusicTheme = themeName;

    const palette = themePalettes[themeName];

    const textColor = themeTextColors[themeName];

    const root = document.documentElement;

    // 设置五种循环颜色

    palette.forEach((color, index) => {

        root.style.setProperty(

            "--palette-" + (index + 1),

            color
        );
    });

    // 兼容原来的颜色变量

    root.style.setProperty(
        "--blue",
        palette[0]
    );

    root.style.setProperty(
        "--pink",
        palette[1]
    );

    root.style.setProperty(
        "--text-main",
        textColor
    );

    root.style.setProperty(
        "--text-secondary",
        textColor
    );

    root.style.setProperty(
        "--accent-blue",
        textColor
    );

    root.style.setProperty(
        "--accent-pink",
        textColor
    );

    // 网页背景

    document.body.style.background =
        `linear-gradient(
            135deg,
            #FFFFFF,
            ${palette[4]}
        )`;

    // 同步管理员及游客主题选中状态

    document.querySelectorAll(

        "#themeOptions button[data-theme], " +

        "#guestThemeOptions button[data-theme]"

    ).forEach(button => {

        button.classList.toggle(

            "selected",

            button.dataset.theme === themeName
        );
    });
}


// ==============================
// 读取游客自己的主题偏好
// ==============================

function getGuestMusicTheme() {

    try {

        const themeName =
            localStorage.getItem("octaviaGuestTheme");

        return isValidMusicTheme(themeName)

            ? themeName

            : null;

    } catch (error) {

        return null;
    }
}


// ==============================
// 根据当前身份恢复主题
// ==============================

function restoreMusicTheme() {

    if (isAdmin) {

        // 管理员使用云端网站默认主题

        applyMusicTheme(
            musicSettings.theme || "bluepink"
        );

    } else {

        // 游客优先使用自己的主题

        const guestTheme = getGuestMusicTheme();

        applyMusicTheme(

            guestTheme ||

            musicSettings.theme ||

            "bluepink"
        );
    }
}


// ==============================
// 切换并保存主题
// ==============================

async function selectMusicTheme(themeName) {

    if (!isValidMusicTheme(themeName)) {

        return;
    }

    // ==============================
    // 游客模式：仅保存个人主题
    // ==============================

    if (!isAdmin) {

        applyMusicTheme(themeName);

        try {

            localStorage.setItem(

                "octaviaGuestTheme",

                themeName
            );

        } catch (error) {

            console.warn(
                "无法保存浏览器主题偏好",
                error
            );
        }

        console.log(
            "已切换个人浏览主题 ♡"
        );

        return;
    }

    // ==============================
    // 管理员模式：保存网站默认主题
    // ==============================

    if (themeSaving) return;

    themeSaving = true;

    const previousTheme =
        currentMusicTheme;

    // 禁用主题按钮，防止重复提交

    document.querySelectorAll(

        "#themeOptions button[data-theme], " +

        "#guestThemeOptions button[data-theme]"

    ).forEach(button => {

        button.disabled = true;
    });

    try {

        const { data, error } =
            await supabaseClient
                .from("music_settings")
                .update({

                    theme: themeName,

                    updated_at:
                        new Date().toISOString()
                })
                .eq("id", 1)
                .select("id")
                .maybeSingle();

        if (error) {

            throw error;
        }

        if (!data) {

            throw new Error(
                "没有修改权限或网站配置不存在"
            );
        }

        // 保存成功后更新网站默认主题

        musicSettings.theme = themeName;

        restoreMusicTheme();

        console.log(
            "网站默认主题已同步至云端 ♡"
        );

    } catch (error) {

        if (isAdmin) {

            applyMusicTheme(previousTheme);

        } else {

            restoreMusicTheme();
        }

        console.error(

            "主题保存失败：",

            error
        );

        showMusicAlert(
            "主题保存失败：" + error.message
        );

    } finally {

        themeSaving = false;

        document.querySelectorAll(

            "#themeOptions button[data-theme], " +

            "#guestThemeOptions button[data-theme]"

        ).forEach(button => {

            button.disabled = false;
        });
    }
}


// ==============================
// 管理员主题按钮
// ==============================

document.querySelectorAll("#themeOptions button")
    .forEach(button => {

        button.onclick = () => {

            selectMusicTheme(
                button.dataset.theme
            );
        };
    });


// ==============================
// 游客恢复网站默认主题
// ==============================

function resetGuestMusicTheme() {

    if (isAdmin) return;

    try {

        localStorage.removeItem(
            "octaviaGuestTheme"
        );

    } catch (error) {

        console.warn(error);
    }

    applyMusicTheme(
        musicSettings.theme || "bluepink"
    );
}


// ==============================
// 登录及退出时恢复对应主题
// ==============================

const musicThemeAccountObserver =
    new MutationObserver(() => {

        restoreMusicTheme();
    });

musicThemeAccountObserver.observe(

    document.getElementById("accountStatus"),

    {

        childList: true,

        characterData: true,

        subtree: true
    }
);


// ==============================
// 初始化主题
// ==============================

restoreMusicTheme();

// ==============================
// 28. 热门歌曲排行榜
// ==============================

// 打开排行榜

document.getElementById("rankingButton")
    .onclick = () => {

        showPage("ranking");

        navButtons[0].classList.add("active");

        renderRanking();
    };

// 返回歌单首页

document.getElementById("rankingBackButton")
    .onclick = () => {

        showPage("home");
    };

    // 计算热门歌曲排名

let currentRankingPeriod = "all";

function getSongRanking() {

    const ranking = new Map();

    // 根据时间范围筛选点歌记录

const today = todayDate();

const currentMonth = today.slice(0, 7);

const currentYear = today.slice(0, 4);

const filteredRequests = requests.filter(record => {

    if (currentRankingPeriod === "month") {

        return record.date.startsWith(currentMonth)
            && record.date <= today;
    }

    if (currentRankingPeriod === "year") {

        return record.date.startsWith(currentYear)
            && record.date <= today;
    }

    return true;
});

filteredRequests.forEach(record => {
        const song = getRequestSong(record);

        if (!ranking.has(record.songId)) {

            ranking.set(record.songId, {
                id: record.songId,
                name: song.name,
                artist: song.artist,
                total: 0,
                sung: 0,
                pending: 0
            });
        }

        const item = ranking.get(record.songId);

        item.total++;

        if (record.status === "sung") {
            item.sung++;
        } else {
            item.pending++;
        }
    });

    return [...ranking.values()].sort(
        (a, b) => b.total - a.total
    );
}

// 显示热门歌曲排行榜

function renderRanking() {

    const container =
        document.getElementById("rankingList");

    container.replaceChildren();

    const ranking = getSongRanking();

    if (ranking.length === 0) {

        container.appendChild(
            makeElement("div", "empty", "暂无点歌记录 ♡")
        );

        return;
    }

    ranking.forEach((song, index) => {

        const card = makeElement(
            "div", "ranking-card"
        );

        const header = makeElement(
            "div", "ranking-header"
        );

        const rank = makeElement(
            "div",
            "ranking-number rank-" + (index + 1),
            String(index + 1).padStart(2, "0")
        );

        const info = makeElement(
            "div", "ranking-info"
        );

        info.append(
            makeElement("h3", "", song.name),
            makeElement("p", "", song.artist)
        );

        const count = makeElement(
            "div", "ranking-count"
        );

        count.append(
            makeElement("strong", "", song.total + " 次"),
            makeElement("p", "", "累计点歌")
        );

        header.append(rank, info, count);

        const bar = makeElement(
            "div", "ranking-bar"
        );

        const fill = makeElement(
            "div", "ranking-fill"
        );

        fill.style.width =
            (song.total / ranking[0].total * 100) + "%";

        bar.appendChild(fill);

        const footer = makeElement(
            "div", "ranking-footer"
        );

        footer.append(
            makeElement("span", "ranking-sung",
                "已演唱 " + song.sung + " 次"),

            makeElement("span", "ranking-pending",
                "待演唱 " + song.pending + " 次")
        );

        card.append(header, bar, footer);

        container.appendChild(card);
    });
}
// 主题按钮五色预览

document.querySelectorAll("#themeOptions button")
    .forEach(button => {

        const palette =
            themePalettes[button.dataset.theme];

        if (!palette) return;

        const name = button.textContent.trim();

        button.replaceChildren();

        const preview = makeElement(
            "div", "theme-preview"
        );

        palette.forEach(color => {

            const block = makeElement(
                "span", "theme-color"
            );

            block.style.background = color;

            preview.appendChild(block);
        });

        const label = makeElement(
            "span", "theme-name", name
        );

        button.append(preview, label);
    });

    // 排行榜时间筛选切换

document.querySelectorAll("#rankingCategories button")
    .forEach(button => {

        button.addEventListener("click", () => {

            currentRankingPeriod = button.dataset.period;

            document.querySelectorAll("#rankingCategories button")
                .forEach(item => {
                    item.classList.remove("selected");
                });

            button.classList.add("selected");

            renderRanking();
        });
    });

    // ==============================
// 29. 许久未唱功能
// ==============================

// 独立演唱记录

let singingRecords = [];

const singingOperatingIds = new Set();

// 当前未演唱筛选条件

let currentForgottenDays = "30";


// 获取歌曲最近一次演唱日期

function getLastSungDate(song) {

    if (!isAdmin) return null;

    // 粉丝点歌演唱记录

    const dates = requests
        .filter(record =>
            record.songId === song.id &&
            record.status === "sung" &&
            record.sungDate
        )
        .map(record => record.sungDate);

    // 独立演唱记录

    const manualDates = singingRecords
        .filter(record =>
            record.songId === song.id &&
            record.date
        )
        .map(record => record.date);

    dates.push(...manualDates);

    if (song.lastSung) {

        dates.push(song.lastSung);
    }

    if (dates.length === 0) {

        return null;
    }

    return dates.sort().reverse()[0];
}


// 计算距离上次演唱的天数

function getDaysSinceSung(song) {

    const lastDate = getLastSungDate(song);

    if (!lastDate) {

        return null;
    }

    const today = Date.parse(todayDate());

    const previous = Date.parse(lastDate);

    return Math.max(
        0,
        Math.floor(
            (today - previous) /
            (1000 * 60 * 60 * 24)
        )
    );
}


// 获取符合条件的歌曲

function getForgottenSongs() {

    if (!isAdmin) return [];

    const results = songs.map(song => {

        return {

            ...song,

            lastSungDate:
                getLastSungDate(song),

            daysSinceSung:
                getDaysSinceSung(song)
        };
    });

    // 从未演唱的歌曲

    if (currentForgottenDays === "never") {

        return results.filter(song =>
            song.daysSinceSung === null
        );
    }

    // 按未演唱天数筛选

    const minimumDays =
        Number(currentForgottenDays);

    return results
        .filter(song =>
            song.daysSinceSung !== null &&
            song.daysSinceSung >= minimumDays
        )
        .sort((a, b) =>
            b.daysSinceSung - a.daysSinceSung
        );
}


// 渲染许久未唱歌曲列表

function renderForgottenSongs() {

    const container =
        document.getElementById("forgottenList");

    container.replaceChildren();

    // 游客不显示私人演唱信息

    if (!isAdmin) return;

    const results = getForgottenSongs();

    if (results.length === 0) {

        container.appendChild(
            makeElement(
                "div",
                "empty",
                "暂无符合条件的歌曲 ♡"
            )
        );

        return;
    }

    // 显示歌曲数量

    container.appendChild(
        makeElement(
            "p",
            "forgotten-count",
            "共 " + results.length + " 首歌曲"
        )
    );

    results.forEach(song => {

        const card = makeElement(
            "div",
            "forgotten-card"
        );

        const header = makeElement(
            "div",
            "forgotten-header"
        );

        const icon = makeElement(
            "div",
            "forgotten-icon",
            "♫"
        );

        const info = makeElement(
            "div",
            "forgotten-info"
        );

        info.append(

            makeElement(
                "h3",
                "",
                song.name
            ),

            makeElement(
                "p",
                "",
                song.artist
            )
        );

        const days = makeElement(

            "div",

            "forgotten-days",

            song.daysSinceSung === null
                ? "从未演唱"
                : song.daysSinceSung + " 天"
        );

        header.append(icon, info, days);

        const footer = makeElement(
            "div",
            "forgotten-footer"
        );

        const date = makeElement(

            "span",

            "forgotten-date",

            song.lastSungDate
                ? "上次演唱：" +
                    song.lastSungDate
                : "暂无演唱记录"
        );

        const sungButton = makeElement(

            "button",

            "forgotten-sung-button",

            "记录演唱"
        );

        sungButton.type = "button";

        sungButton.disabled =
            singingOperatingIds.has(song.id);

        sungButton.onclick = () => {

            recordSongSinging(song.id);
        };

        footer.append(date, sungButton);

        card.append(header, footer);

        container.appendChild(card);
    });
}


// ==============================
// 手动记录歌曲演唱
// ==============================

async function recordSongSinging(songId) {

    // 检查管理员权限

    if (!isAdmin) {

        showMusicAlert("仅管理员可以记录演唱");

        return;
    }

    // 防止重复提交

    if (singingOperatingIds.has(songId)) {
        return;
    }

    const song = songs.find(
        item => item.id === songId
    );

    if (!song) return;

   const input = await showMusicPrompt(

    "请选择《" + song.name +
    "》的演唱日期",

    todayDate(),

    {
        type: "date",

        title: "记录演唱 ♡",

        max: todayDate(),

        confirmText: "保存记录",

        cancelText: "取消"
    }
);

    if (input === null) return;

    const date = input.trim();

    // 验证演唱日期

    if (

        !/^\d{4}-\d{2}-\d{2}$/.test(date) ||

        isNaN(Date.parse(date)) ||

        new Date(date)
            .toISOString()
            .slice(0, 10) !== date ||

        date > todayDate()

    ) {

        showMusicAlert(
            "请输入有效的演唱日期，不能晚于今天。"
        );

        return;
    }

    singingOperatingIds.add(songId);

    renderForgottenSongs();

    try {

        // 保存演唱记录至 Supabase

        const { data, error } =
            await supabaseClient
                .from("singing_records")
                .insert({

                    id: Date.now(),

                    song_id: song.id,

                    song_name: song.name,

                    artist: song.artist,

                    date: date
                })
                .select(
                    "id, song_id, song_name, artist, date"
                )
                .single();

        if (error) throw error;

        // 云端保存成功后更新页面

        if (isAdmin) {

            if (!singingRecords.some(
                record => record.id === data.id
            )) {

                singingRecords.push({

                    id: data.id,

                    songId: data.song_id,

                    songName: data.song_name,

                    artist: data.artist,

                    date: data.date
                });
            }

            // 更新相关页面

            renderSongs();

            renderForgottenSongs();

            if (
                typeof renderStatistics === "function"
            ) {

                renderStatistics();
            }

            console.log(
                "演唱记录已同步至云端 ♡"
            );

            showMusicAlert("演唱记录已保存 ♡");
        }

    } catch (error) {

        console.error(
            "演唱记录保存失败：",
            error
        );

        showMusicAlert("保存失败：" + error.message);

    } finally {

        singingOperatingIds.delete(songId);

        renderSongs();

        renderForgottenSongs();
    }
}


// ==============================
// 许久未唱时间筛选按钮
// ==============================

document.querySelectorAll("#forgottenCategories button")
    .forEach(button => {

        button.addEventListener("click", () => {

            if (!isAdmin) return;

            currentForgottenDays =
                button.dataset.days;

            document.querySelectorAll(
                "#forgottenCategories button"
            ).forEach(item => {

                item.classList.remove("selected");
            });

            button.classList.add("selected");

            renderForgottenSongs();
        });
    });


// 进入许久未唱页面

document.getElementById("forgottenButton")
    .onclick = () => {

        if (!isAdmin) return;

        showPage("forgotten");

        navButtons[0].classList.add("active");

        renderForgottenSongs();
    };


// 返回歌单

document.getElementById("forgottenBackButton")
    .onclick = () => {

        showPage("home");
    };

  // ==============================
// 30. 演唱统计功能
// ==============================

// 当前演唱统计时间范围

let currentStatisticsPeriod = "month";


// 演唱历史记录操作状态

const historyOperatingIds = new Set();


// ==============================
// 合并所有实际演唱记录
// ==============================

function getAllSingingRecords() {

    // 游客不能读取私人演唱统计

    if (!isAdmin) return [];

    // 粉丝点歌演唱记录

    const requestSinging = requests
        .filter(record =>
            record.status === "sung" &&
            record.sungDate
        )
        .map(record => {

            const song = getRequestSong(record);

            return {

                id: "request-" + record.id,

                recordId: record.id,

                songId: record.songId,

                songName: song.name,

                artist: song.artist,

                date: record.sungDate,

                source: "request",

                fanName: getFanName(record.fanId)
            };
        });

    // 自主演唱记录

    const manualSinging = singingRecords
        .map(record => {

            return {

                ...record,

                id: "manual-" + record.id,

                recordId: record.id,

                source: "manual",

                fanName: ""
            };
        });

    // 合并并按照日期从新到旧排序

    return [

        ...requestSinging,

        ...manualSinging

    ].filter(record =>

        record.date &&
        record.date <= todayDate()

    ).sort((a, b) =>

        b.date.localeCompare(a.date)
    );
}


// ==============================
// 根据时间范围筛选演唱记录
// ==============================

function getFilteredSingingRecords() {

    if (!isAdmin) return [];

    const records = getAllSingingRecords();

    const today = todayDate();

    const currentMonth = today.slice(0, 7);

    const currentYear = today.slice(0, 4);

    return records.filter(record => {

        if (record.date > today) {

            return false;
        }

        if (currentStatisticsPeriod === "month") {

            return record.date.startsWith(
                currentMonth
            );
        }

        if (currentStatisticsPeriod === "year") {

            return record.date.startsWith(
                currentYear
            );
        }

        return true;
    });
}


// ==============================
// 更新演唱统计数字
// ==============================

function updateSingingSummary() {

    const records =
        getFilteredSingingRecords();

    // 1. 总演唱次数

    const total = records.length;

    // 2. 不重复的演唱曲目数量

    const songCount = new Set(

        records.map(record => record.songId)

    ).size;

    // 3. 实际演唱天数

    const days = new Set(

        records.map(record => record.date)

    ).size;

    // 4. 日均演唱次数

    const average = days > 0

        ? (total / days).toFixed(2)

        : "0.00";

    // 更新页面数字

    document.getElementById("singingTotal")
        .textContent = total;

    document.getElementById("singingSongCount")
        .textContent = songCount;

    document.getElementById("singingDays")
        .textContent = days;

    document.getElementById("singingAverage")
        .textContent = average;
}


// ==============================
// 生成演唱趋势数据
// ==============================

function getSingingTrend() {

    if (!isAdmin) return [];

    const records =
        getFilteredSingingRecords();

    const trend = new Map();

    const today = todayDate();

    // 本月：按每天统计

    if (currentStatisticsPeriod === "month") {

        const month = today.slice(0, 7);

        const currentDay =
            Number(today.slice(8, 10));

        for (

            let day = 1;

            day <= currentDay;

            day++

        ) {

            const key = month + "-" +

                String(day).padStart(2, "0");

            trend.set(key, 0);
        }
    }

    // 本年：按每月统计

    if (currentStatisticsPeriod === "year") {

        const year = today.slice(0, 4);

        for (

            let month = 1;

            month <= 12;

            month++

        ) {

            const key = year + "-" +

                String(month).padStart(2, "0");

            trend.set(key, 0);
        }
    }

    // 累计演唱次数

    records.forEach(record => {

        let key = record.date;

        if (currentStatisticsPeriod === "year") {

            key = record.date.slice(0, 7);
        }

        if (currentStatisticsPeriod === "all") {

            key = record.date.slice(0, 4);
        }

        trend.set(

            key,

            (trend.get(key) || 0) + 1
        );
    });

    // 按时间顺序返回数据

    return Array.from(trend.entries())

        .sort((a, b) =>

            a[0].localeCompare(b[0])
        )

        .map(([date, count]) => ({

            date: date,

            count: count
        }));
}


// ==============================
// 渲染演唱趋势图
// ==============================

function renderSingingTrend() {

    const container =
        document.getElementById("singingTrend");

    container.replaceChildren();

    if (!isAdmin) return;

    const data = getSingingTrend();

    if (data.length === 0) {

        container.appendChild(

            makeElement(

                "div",

                "empty",

                "暂无演唱记录 ♡"
            )
        );

        return;
    }

    // 获取最大演唱次数

    const maxCount = Math.max(

        1,

        ...data.map(item => item.count)
    );

    const chart = makeElement(

        "div",

        "singing-chart"
    );

    data.forEach((item, index) => {

        const column = makeElement(

            "div",

            "singing-chart-column"
        );

        const value = makeElement(

            "span",

            "singing-chart-value",

            String(item.count)
        );

        const track = makeElement(

            "div",

            "singing-chart-track"
        );

        const bar = makeElement(

            "div",

            "singing-chart-bar"
        );

        // 计算柱状图高度

        bar.style.height =

            (item.count / maxCount * 100) + "%";

        // 五色循环

        bar.style.background =

            "var(--palette-" +

            (index % 5 + 1) + ")";

        // 设置日期标签

        let labelText = item.date;

        if (currentStatisticsPeriod === "month") {

            labelText =

                Number(item.date.slice(8, 10))

                + "日";
        }

        if (currentStatisticsPeriod === "year") {

            labelText =

                Number(item.date.slice(5, 7))

                + "月";
        }

        if (currentStatisticsPeriod === "all") {

            labelText = item.date + "年";
        }

        const label = makeElement(

            "span",

            "singing-chart-label",

            labelText
        );

        column.title =

            item.date +

            "：演唱 " +

            item.count +

            " 次";

        track.appendChild(bar);

        column.append(

            value,

            track,

            label
        );

        chart.appendChild(column);
    });

    container.appendChild(chart);
}


// ==============================
// 计算实际演唱频率排行榜
// ==============================

function getSingingRanking() {

    if (!isAdmin) return [];

    const records =
        getFilteredSingingRecords();

    const ranking = new Map();

    records.forEach(record => {

        if (!ranking.has(record.songId)) {

            ranking.set(record.songId, {

                id: record.songId,

                name: record.songName,

                artist: record.artist,

                total: 0,

                requestCount: 0,

                manualCount: 0
            });
        }

        const item =
            ranking.get(record.songId);

        item.total++;

        // 区分演唱来源

        if (record.source === "request") {

            item.requestCount++;

        } else {

            item.manualCount++;
        }
    });

    // 按实际演唱次数从高到低排序

    return Array.from(ranking.values())

        .sort((a, b) =>

            b.total - a.total
        );
}


// ==============================
// 渲染实际演唱频率排行榜
// ==============================

function renderSingingRanking() {

    const container =
        document.getElementById("singingRanking");

    container.replaceChildren();

    if (!isAdmin) return;

    const ranking =
        getSingingRanking();

    if (ranking.length === 0) {

        container.appendChild(

            makeElement(

                "div",

                "empty",

                "暂无演唱记录 ♡"
            )
        );

        return;
    }

    ranking.forEach((song, index) => {

        const card = makeElement(

            "div",

            "ranking-card"
        );

        const header = makeElement(

            "div",

            "ranking-header"
        );

        // 排名数字

        const rank = makeElement(

            "div",

            "ranking-number rank-" +

            (index + 1),

            String(index + 1)

                .padStart(2, "0")
        );

        // 歌曲信息

        const info = makeElement(

            "div",

            "ranking-info"
        );

        info.append(

            makeElement(
                "h3",
                "",
                song.name
            ),

            makeElement(
                "p",
                "",
                formatSongArtists(song.artist)
            )
        );

        // 实际演唱次数

        const count = makeElement(

            "div",

            "ranking-count"
        );

        count.append(

            makeElement(

                "strong",

                "",

                song.total + " 次"
            ),

            makeElement(

                "p",

                "",

                "实际演唱"
            )
        );

        header.append(

            rank,

            info,

            count
        );

        // 演唱频率进度条

        const bar = makeElement(

            "div",

            "ranking-bar"
        );

        const fill = makeElement(

            "div",

            "ranking-fill"
        );

        fill.style.width =

            (song.total /

            ranking[0].total * 100) + "%";

        fill.style.background =

            "var(--palette-" +

            (index % 5 + 1) + ")";

        bar.appendChild(fill);

        // 演唱来源

        const footer = makeElement(

            "div",

            "ranking-footer"
        );

        footer.append(

            makeElement(

                "span",

                "ranking-sung",

                "粉丝点歌 " +

                song.requestCount +

                " 次"
            ),

            makeElement(

                "span",

                "ranking-pending",

                "自主演唱 " +

                song.manualCount +

                " 次"
            )
        );

        card.append(

            header,

            bar,

            footer
        );

        container.appendChild(card);
    });
}


// ==============================
// 修改演唱日期
// ==============================

async function editSingingHistory(record) {

    if (!isAdmin) return;

    if (historyOperatingIds.has(record.id)) {

        return;
    }

    historyOperatingIds.add(record.id);

    renderSingingHistory();

    try {

        // 获取当前管理员身份

        const {

            data: initialUserData,

            error: initialUserError

        } = await supabaseClient.auth.getUser();

        if (

            initialUserError ||

            !initialUserData.user ||

            !isAdmin

        ) {

            throw new Error("请重新登录管理员账号");
        }

        const adminUserId =
            initialUserData.user.id;


        // 自定义日期选择弹窗

        const newDate = await showMusicPrompt(

            "请选择《" + record.songName +
            "》的演唱日期",

            record.date,

            {

                type: "date",

                title: "修改演唱日期 ♡",

                max: todayDate(),

                confirmText: "保存日期",

                cancelText: "取消"
            }
        );

        if (!newDate || !isAdmin) return;


        // 验证演唱日期

        if (

            !/^\d{4}-\d{2}-\d{2}$/.test(newDate) ||

            isNaN(Date.parse(newDate)) ||

            new Date(newDate)
                .toISOString()
                .slice(0, 10) !== newDate ||

            newDate > todayDate()

        ) {

            showMusicAlert(

                "请选择有效的演唱日期，不能晚于今天。",

                "warning",

                "日期格式错误"
            );

            return;
        }

        if (newDate === record.date) return;


        // 再次检查管理员身份

        const {

            data: userData,

            error: userError

        } = await supabaseClient.auth.getUser();

        if (

            userError ||

            !userData.user ||

            userData.user.id !== adminUserId ||

            !isAdmin ||

            !(await checkAdminIdentity(userData.user))

        ) {

            throw new Error("管理员权限已失效");
        }

        if (!isAdmin) return;


        // 获取真实数据库记录 ID

        const recordId = record.recordId;

        if (!Number.isSafeInteger(recordId)) {

            throw new Error("演唱记录编号错误");
        }

        let result;


        // 修改粉丝点歌演唱日期

        if (record.source === "request") {

            result = await supabaseClient

                .from("requests")

                .update({

                    sung_date: newDate
                })

                .eq("id", recordId)

                .eq("status", "sung")

                .eq("sung_date", record.date)

                .select("id")

                .maybeSingle();

        } else if (record.source === "manual") {

            // 修改独立演唱记录

            result = await supabaseClient

                .from("singing_records")

                .update({

                    date: newDate
                })

                .eq("id", recordId)

                .eq("date", record.date)

                .select("id")

                .maybeSingle();

        } else {

            throw new Error("未知的演唱记录来源");
        }

        if (result.error) {

            throw result.error;
        }

        if (!result.data) {

            throw new Error(

                "记录不存在、已发生变化或没有修改权限"
            );
        }

        if (!isAdmin) return;


        // 更新当前内存中的记录

        if (record.source === "request") {

            requests = requests.map(item =>

                item.id === recordId

                    ? {

                        ...item,

                        sungDate: newDate
                    }

                    : item
            );

        } else {

            singingRecords = singingRecords.map(item =>

                item.id === recordId

                    ? {

                        ...item,

                        date: newDate
                    }

                    : item
            );
        }


        // 重新读取最新云端数据

        await loadCloudRequests();

        if (!isAdmin) return;

        await loadCloudSingingRecords();

        if (!isAdmin) return;


        // 更新所有相关页面

        renderSongs();

        renderForgottenSongs();

        renderStatistics();

        showMusicAlert(

            "《" + record.songName + "》" +

            "\n演唱日期已修改为：" + newDate,

            "success",

            "修改成功 ♡"
        );

    } catch (error) {

        console.error(

            "修改演唱日期失败：",

            error
        );

        if (isAdmin) {

            showMusicAlert(

                "修改演唱日期失败：" +

                error.message,

                "error",

                "修改失败"
            );
        }

    } finally {

        historyOperatingIds.delete(record.id);

        renderSingingHistory();
    }
}


// ==============================
// 删除或撤销演唱记录
// ==============================

async function deleteSingingHistory(record) {

    if (!isAdmin) return;

    if (historyOperatingIds.has(record.id)) {

        return;
    }

    historyOperatingIds.add(record.id);

    renderSingingHistory();

    try {

        // 获取当前管理员身份

        const {

            data: initialUserData,

            error: initialUserError

        } = await supabaseClient.auth.getUser();

        if (

            initialUserError ||

            !initialUserData.user ||

            !isAdmin

        ) {

            throw new Error("请重新登录管理员账号");
        }

        const adminUserId =
            initialUserData.user.id;


        // 判断演唱来源

        const isRequest =
            record.source === "request";


        // 自定义删除确认弹窗

        const confirmed =
            await showMusicConfirm(

                "歌曲：" + record.songName +

                "\n演唱日期：" + record.date +

                "\n\n" +

                (

                    isRequest

                    ? "确定撤销本次演唱吗？\n\n" +

                      "粉丝点歌记录将恢复为待演唱，" +

                      "不会删除原有点歌记录。"

                    : "确定删除这条演唱记录吗？\n\n" +

                      "删除后将更新演唱统计，" +

                      "不会影响正式歌单。"
                ),

                isRequest

                    ? "撤销演唱 ♡"

                    : "删除演唱记录",

                isRequest

                    ? "确认撤销"

                    : "确认删除"
            );

        if (!confirmed || !isAdmin) return;


        // 再次检查管理员身份

        const {

            data: userData,

            error: userError

        } = await supabaseClient.auth.getUser();

        if (

            userError ||

            !userData.user ||

            userData.user.id !== adminUserId ||

            !isAdmin ||

            !(await checkAdminIdentity(userData.user))

        ) {

            throw new Error("管理员权限已失效");
        }

        if (!isAdmin) return;


        // 获取真实数据库记录 ID

        const recordId = record.recordId;

        if (!Number.isSafeInteger(recordId)) {

            throw new Error("演唱记录编号错误");
        }

        let result;


        if (isRequest) {

            // 保留粉丝点歌
            // 仅撤销已演唱状态

            result = await supabaseClient

                .from("requests")

                .update({

                    status: "pending",

                    sung_date: null
                })

                .eq("id", recordId)

                .eq("status", "sung")

                .eq("sung_date", record.date)

                .select("id")

                .maybeSingle();

        } else if (record.source === "manual") {

            // 删除独立演唱记录

            result = await supabaseClient

                .from("singing_records")

                .delete()

                .eq("id", recordId)

                .eq("date", record.date)

                .select("id")

                .maybeSingle();

        } else {

            throw new Error("未知的演唱记录来源");
        }

        if (result.error) {

            throw result.error;
        }

        if (!result.data) {

            throw new Error(

                "记录不存在、已发生变化或没有操作权限"
            );
        }

        if (!isAdmin) return;


        // 更新当前内存中的记录

        if (isRequest) {

            requests = requests.map(item =>

                item.id === recordId

                    ? {

                        ...item,

                        status: "pending",

                        sungDate: null
                    }

                    : item
            );

        } else {

            singingRecords = singingRecords.filter(

                item => item.id !== recordId
            );
        }


        // 重新加载云端记录

        await loadCloudRequests();

        if (!isAdmin) return;

        await loadCloudSingingRecords();

        if (!isAdmin) return;


        // 更新所有相关页面

        renderSongs();

        renderForgottenSongs();

        renderStatistics();


        // 显示操作成功提示

        showMusicAlert(

            isRequest

                ? "已撤销本次演唱，点歌记录已恢复为待演唱。"

                : "演唱记录已删除，相关统计已更新。",

            "success",

            isRequest

                ? "撤销成功 ♡"

                : "删除成功 ♡"
        );

    } catch (error) {

        console.error(

            "演唱记录操作失败：",

            error
        );

        if (isAdmin) {

            showMusicAlert(

                "操作失败：" + error.message,

                "error",

                "操作失败"
            );
        }

    } finally {

        historyOperatingIds.delete(record.id);

        renderSingingHistory();
    }
}


// ==============================
// 渲染演唱历史记录
// ==============================

function renderSingingHistory() {

    const container =
        document.getElementById("singingHistory");

    container.replaceChildren();

    if (!isAdmin) return;

    const records =
        getFilteredSingingRecords();

    if (records.length === 0) {

        container.appendChild(

            makeElement(

                "div",

                "empty",

                "暂无演唱历史 ♡"
            )
        );

        return;
    }

    let previousDate = "";

    records.forEach((record, index) => {

        // 按演唱日期分组

        if (record.date !== previousDate) {

            const dateTitle = makeElement(

                "div",

                "singing-history-date",

                record.date
            );

            container.appendChild(dateTitle);

            previousDate = record.date;
        }


        // 演唱记录卡片

        const card = makeElement(

            "div",

            "singing-history-card"
        );

        const icon = makeElement(

            "div",

            "singing-history-icon",

            "♫"
        );

        icon.style.background =

            "var(--palette-" +

            (index % 5 + 1) + ")";


        // 歌曲与歌手

        const info = makeElement(

            "div",

            "singing-history-info"
        );

        info.append(

            makeElement(

                "h3",

                "",

                record.songName
            ),

            makeElement(

                "p",

                "",

                formatSongArtists(record.artist)
            )
        );


        // 演唱来源

        const source = makeElement(

            "div",

            "singing-history-source",

            record.source === "request"

                ? "粉丝点歌"

                : "自主演唱"
        );


        // 显示点歌粉丝昵称

        if (record.source === "request") {

            info.appendChild(

                makeElement(

                    "p",

                    "singing-history-fan",

                    "点歌粉丝：" +

                    record.fanName
                )
            );
        }


        // ==============================
        // 管理员操作按钮
        // ==============================

        const actions = makeElement(

            "div",

            "singing-history-actions"
        );


        // 修改日期按钮

        const editButton = makeElement(

            "button",

            "singing-history-edit",

            "修改日期"
        );

        editButton.type = "button";

        editButton.disabled =

            historyOperatingIds.has(record.id);

        editButton.onclick = () => {

            editSingingHistory(record);
        };


        // 删除或撤销按钮

        const deleteButton = makeElement(

            "button",

            "singing-history-delete",

            record.source === "request"

                ? "撤销演唱"

                : "删除记录"
        );

        deleteButton.type = "button";

        deleteButton.disabled =

            historyOperatingIds.has(record.id);

        deleteButton.onclick = () => {

            deleteSingingHistory(record);
        };


        // 添加操作按钮

        actions.append(

            editButton,

            deleteButton
        );

        info.appendChild(actions);


        // 生成完整记录卡片

        card.append(

            icon,

            info,

            source
        );

        container.appendChild(card);
    });
}


// ==============================
// 清空私人演唱统计
// ==============================

function clearSingingStatistics() {

    document.getElementById("singingTotal")
        .textContent = "0";

    document.getElementById("singingSongCount")
        .textContent = "0";

    document.getElementById("singingDays")
        .textContent = "0";

    document.getElementById("singingAverage")
        .textContent = "0.00";

    document.getElementById("singingTrend")
        .replaceChildren();

    document.getElementById("singingRanking")
        .replaceChildren();

    document.getElementById("singingHistory")
        .replaceChildren();
}


// ==============================
// 统一更新演唱统计页面
// ==============================

function renderStatistics() {

    // 游客不显示私人演唱统计

    if (!isAdmin) {

        clearSingingStatistics();

        return;
    }

    updateSingingSummary();

    renderSingingTrend();

    renderSingingRanking();

    renderSingingHistory();
}


// ==============================
// 演唱统计时间筛选
// ==============================

document.querySelectorAll("#statisticsCategories button")
    .forEach(button => {

        button.addEventListener("click", () => {

            if (!isAdmin) return;

            currentStatisticsPeriod =

                button.dataset.period;

            document.querySelectorAll(

                "#statisticsCategories button"

            ).forEach(item => {

                item.classList.remove("selected");
            });

            button.classList.add("selected");

            renderStatistics();
        });
    });


// ==============================
// 进入演唱统计页面
// ==============================

document.getElementById("statisticsButton")
    .onclick = async () => {

        if (!isAdmin) return;

        showPage("statistics");

        navButtons[0].classList.add("active");

        renderStatistics();

        // 重新读取最新云端点歌记录

        await loadCloudRequests();

        if (!isAdmin) return;

        // 重新读取最新云端演唱记录

        await loadCloudSingingRecords();

        if (!isAdmin) return;

        // 刷新所有统计信息

        renderStatistics();
    };


// ==============================
// 返回歌单
// ==============================

document.getElementById("statisticsBackButton")
    .onclick = () => {

        showPage("home");
    };


// ==============================
// 监听登录状态变化
// ==============================

const statisticsAccountObserver =
    new MutationObserver(() => {

        if (!isAdmin) {

            clearSingingStatistics();

            currentStatisticsPeriod = "month";

            document.querySelectorAll(

                "#statisticsCategories button"

            ).forEach(button => {

                button.classList.toggle(

                    "selected",

                    button.dataset.period === "month"
                );
            });
        }
    });

statisticsAccountObserver.observe(

    document.getElementById("accountStatus"),

    {

        childList: true,

        characterData: true,

        subtree: true
    }
);

    // ==============================
// 31. 完成数据初始化后刷新首页
// ==============================

renderSongs();

// ==============================
// 32. 云端数据备份与恢复
// ==============================

let backupOperating = false;


// ==============================
// 分页读取云端数据
// ==============================

async function readBackupRows(createQuery) {

    const rows = [];

    const pageSize = 500;

    let offset = 0;

    while (true) {

        if (!isAdmin) {

            throw new Error("管理员权限已失效");
        }

        const { data, error } = await createQuery()

            .order("id", { ascending: true })

            .range(
                offset,
                offset + pageSize - 1
            );

        if (error) {

            throw error;
        }

        if (!isAdmin) {

            throw new Error("管理员权限已失效");
        }

        rows.push(...(data || []));

        if (!data || data.length < pageSize) {

            break;
        }

        offset += pageSize;
    }

    return rows;
}


// ==============================
// 获取完整云端备份数据
// ==============================

async function getCloudBackupData() {

    if (!isAdmin) {

        throw new Error("仅管理员可以备份数据");
    }

    // 验证当前登录身份

    const { data, error } =
        await supabaseClient.auth.getUser();

    if (error || !data.user) {

        throw new Error("请重新登录管理员账号");
    }

    const allowed =
        await checkAdminIdentity(data.user);

    if (!allowed || !isAdmin) {

        throw new Error("没有管理员权限");
    }


    // 同时读取所有云端数据

    const [

        cloudSongs,

        cloudFans,

        cloudRequests,

        cloudLearningSongs,

        cloudSingingRecords,

        cloudSettings

    ] = await Promise.all([

        // 歌曲及收藏记录

        readBackupRows(() =>

            supabaseClient.rpc(
                "get_admin_songs"
            )
        ),

        // 粉丝名单

        readBackupRows(() =>

            supabaseClient
                .from("fans")
                .select("*")
        ),

        // 点歌记录

        readBackupRows(() =>

            supabaseClient
                .from("requests")
                .select("*")
        ),

        // 待学歌曲

        readBackupRows(() =>

            supabaseClient
                .from("learning_songs")
                .select("*")
        ),

        // 演唱记录

        readBackupRows(() =>

            supabaseClient
                .from("singing_records")
                .select("*")
        ),

        // 网站公开配置

        readBackupRows(() =>

            supabaseClient
                .from("music_settings")
                .select("*")
        )
    ]);

    if (!isAdmin) {

        throw new Error("管理员权限已失效");
    }


    // 再次验证登录身份

    const currentUser =
        await supabaseClient.auth.getUser();

    if (

        currentUser.error ||

        currentUser.data.user?.id !== data.user.id ||

        !isAdmin

    ) {

        throw new Error("登录状态已发生变化");
    }

    const stillAllowed =
        await checkAdminIdentity(
            currentUser.data.user
        );

    if (!stillAllowed || !isAdmin) {

        throw new Error("管理员权限已失效");
    }

    return {

        songs: cloudSongs,

        fans: cloudFans,

        requests: cloudRequests,

        learning_songs: cloudLearningSongs,

        singing_records: cloudSingingRecords,

        music_settings: cloudSettings
    };
}


// ==============================
// 更新备份操作按钮
// ==============================

function setBackupOperating(operating) {

    backupOperating = operating;

    const buttonIds = [

        "exportDataButton",

        "importDataButton",

        "dataStatusButton"
    ];

    buttonIds.forEach(id => {

        const button =
            document.getElementById(id);

        if (!button) return;

        button.disabled = operating || !isAdmin;

        button.setAttribute(

            "aria-busy",

            String(operating)
        );
    });
}


// ==============================
// 设置备份按钮操作提示
// 保留原有图标及文字排版
// ==============================

function setBackupButtonStatus(button, message) {

    if (!button) return;

    button.title = message;

}


// ==============================
// 生成并下载 JSON 备份
// ==============================

function downloadMusicBackup(backup, filename) {

    const blob = new Blob(

        [
            JSON.stringify(
                backup,
                null,
                4
            )
        ],

        {
            type: "application/json"
        }
    );

    const url =
        URL.createObjectURL(blob);

    const link =
        document.createElement("a");

    try {

        link.href = url;

        link.download = filename;

        document.body.appendChild(link);

        link.click();

    } finally {

        link.remove();

        setTimeout(() => {

            URL.revokeObjectURL(url);

        }, 1000);
    }
}


// ==============================
// 导出云端数据备份
// ==============================

async function exportMusicData() {

    if (!isAdmin || backupOperating) {

        return;
    }

    setBackupOperating(true);

    const button =
        document.getElementById("exportDataButton");

    const originalTitle = button.title;

    setBackupButtonStatus(

        button,

        "正在备份..."
    );

    try {

        const cloudData =
            await getCloudBackupData();

        if (!isAdmin) return;

        const backup = {

            app: "music-room", site: "octavia",

            version: 2,

            source: "supabase",

            exportedAt:
                new Date().toISOString(),

            data: cloudData
        };


        // 生成备份文件名称

        const filename =

            "Octavia_音乐手记_云端备份_" +

            todayDate() +

            "_" +

            new Date()
                .toISOString()
                .replace(/[:.]/g, "-") +

            ".json";


        // 下载备份文件

        downloadMusicBackup(
            backup,
            filename
        );


        // 保存本设备最近备份时间

        try {

            localStorage.setItem(

                "octaviaCloudLastBackup",

                backup.exportedAt
            );

        } catch (error) {

            console.warn(

                "无法保存本地备份时间",

                error
            );
        }

        updateBackupTime();


        // 自定义备份成功弹窗

        showMusicAlert(

            "云端备份文件已生成。\n\n" +

            "歌曲：" +
            cloudData.songs.length + " 首\n" +

            "粉丝：" +
            cloudData.fans.length + " 位\n" +

            "点歌记录：" +
            cloudData.requests.length + " 条\n" +

            "待学歌曲：" +
            cloudData.learning_songs.length + " 首\n" +

            "演唱记录：" +
            cloudData.singing_records.length + " 条\n\n" +

            "请确认下载完成，并妥善保存备份文件。",

            "success",

            "云端备份成功 ♡"
        );

    } catch (error) {

        if (isAdmin) {

            showMusicAlert(

                "云端备份失败：\n\n" +

                error.message,

                "error",

                "备份失败"
            );
        }

        console.error(error);

    } finally {

        button.title = originalTitle;

        setBackupOperating(false);
    }
}


// ==============================
// 绑定导出按钮
// ==============================

document.getElementById("exportDataButton")
    .onclick = exportMusicData;


// ==============================
// 云端数据导入与安全恢复
// ==============================

const backupFileInput =
    document.getElementById("backupFileInput");

backupFileInput.disabled = !isAdmin;


// ==============================
// 验证备份文件
// ==============================

function validateMusicBackup(backup) {

    if (

        !backup ||

        backup.app !== "music-room" ||

        backup.site !== "octavia" ||

        backup.version !== 2 ||

        backup.source !== "supabase" ||

        !backup.data

    ) {

        throw new Error(

            "请选择 Octavia 专属的有效云端 JSON 备份文件"
        );
    }


    // 检查备份时间

    if (

        !backup.exportedAt ||

        Number.isNaN(
            new Date(backup.exportedAt).getTime()
        )

    ) {

        throw new Error("备份时间格式错误");
    }


    // 检查所需数据表

    const requiredTables = [

        "songs",

        "fans",

        "requests",

        "learning_songs",

        "singing_records",

        "music_settings"
    ];

    requiredTables.forEach(table => {

        const rows = backup.data[table];

        if (!Array.isArray(rows)) {

            throw new Error(

                "备份缺少有效数据：" + table
            );
        }

        const ids = new Set();

        rows.forEach(row => {

            if (

                !row ||

                typeof row !== "object" ||

                !Number.isSafeInteger(row.id)

            ) {

                throw new Error(

                    "备份记录格式错误：" + table
                );
            }

            if (ids.has(row.id)) {

                throw new Error(

                    "备份存在重复记录：" + table
                );
            }

            ids.add(row.id);
        });
    });


    // 检查网站配置

    if (

        backup.data.music_settings.length !== 1 ||

        backup.data.music_settings[0].id !== 1

    ) {

        throw new Error("网站配置数据错误");
    }


    // 检查主题配色

    if (!isValidMusicTheme(

        backup.data.music_settings[0].theme

    )) {

        throw new Error("主题配色数据错误");
    }

    return true;
}


// ==============================
// 选择备份文件
// ==============================

document.getElementById("importDataButton")
    .onclick = () => {

        if (!isAdmin || backupOperating) {

            return;
        }

        backupFileInput.value = "";

        backupFileInput.click();
    };


// ==============================
// 读取并恢复云端备份
// ==============================

backupFileInput.addEventListener(

    "change",

    async event => {

        const file = event.target.files[0];

        if (!file || !isAdmin || backupOperating) {

            event.target.value = "";

            return;
        }

        const button =
            document.getElementById("importDataButton");

        const originalTitle = button.title;

        setBackupOperating(true);

        setBackupButtonStatus(

            button,

            "正在验证备份..."
        );

        try {

            // 获取当前管理员身份

            const {

                data: initialUserData,

                error: initialUserError

            } = await supabaseClient.auth.getUser();

            if (

                initialUserError ||

                !initialUserData.user ||

                !isAdmin

            ) {

                throw new Error("请重新登录管理员账号");
            }

            const adminUserId =
                initialUserData.user.id;


            // 读取 JSON 备份文件

            const text = await file.text();

            const backup = JSON.parse(text);

            validateMusicBackup(backup);

            const data = backup.data;

            if (!isAdmin) return;


            // ==============================
            // 第一次自定义确认弹窗
            // ==============================

            const confirmed = await showMusicConfirm(

                "备份文件：" + file.name + "\n\n" +

                "备份时间：" +

                new Date(backup.exportedAt)
                    .toLocaleString("zh-CN") +

                "\n\n" +

                "歌曲：" +
                data.songs.length + " 首\n" +

                "粉丝：" +
                data.fans.length + " 位\n" +

                "点歌记录：" +
                data.requests.length + " 条\n" +

                "待学歌曲：" +
                data.learning_songs.length + " 首\n" +

                "演唱记录：" +
                data.singing_records.length + " 条\n\n" +

                "恢复后将覆盖现有云端数据。\n" +

                "是否继续？",

                "云端备份恢复 ♡",

                "继续恢复"
            );

            if (!confirmed || !isAdmin) return;


            // ==============================
            // 恢复前自动生成安全备份
            // ==============================

            setBackupButtonStatus(

                button,

                "正在生成安全备份..."
            );

            const currentData =
                await getCloudBackupData();

            if (!isAdmin) return;

            const safetyBackup = {

                app: "music-room", site: "octavia",

                version: 2,

                source: "supabase",

                exportedAt:
                    new Date().toISOString(),

                data: currentData
            };


            // 检查安全备份是否有效

            validateMusicBackup(safetyBackup);


            // 安全备份文件名称

            const safetyFilename =

                "Octavia_音乐手记_恢复前安全备份_" +

                new Date()
                    .toISOString()
                    .replace(/[:.]/g, "-") +

                ".json";


            // 下载安全备份

            downloadMusicBackup(

                safetyBackup,

                safetyFilename
            );


            // ==============================
            // 第二次自定义文字确认弹窗
            // ==============================

            setBackupButtonStatus(

                button,

                "等待恢复确认..."
            );

            const finalConfirmation =
                await showMusicPrompt(

                    "已发起恢复前安全备份下载。\n\n" +

                    "请确认备份文件已经保存。\n\n" +

                    "此操作将覆盖当前云端数据，" +

                    "并影响所有设备。\n\n" +

                    "请输入「确认恢复」继续：",

                    "",

                    {

                        type: "text",

                        title: "确认恢复备份 ♡",

                        placeholder: "请输入确认恢复",

                        confirmText: "确认恢复",

                        cancelText: "取消"
                    }
                );

            if (!isAdmin) return;


            // 用户主动取消

            if (finalConfirmation === null) {

                showMusicAlert(

                    "已取消恢复，云端数据未修改。",

                    "info",

                    "已取消恢复 ♡"
                );

                return;
            }


            // 检查确认文字

            if (finalConfirmation !== "确认恢复") {

                showMusicAlert(

                    "确认文字不正确，已停止恢复操作。" +

                    "\n\n云端数据未修改，请重新导入备份。",

                    "warning",

                    "恢复确认未通过"
                );

                return;
            }


            // ==============================
            // 恢复前再次验证管理员身份
            // ==============================

            const {

                data: userData,

                error: userError

            } = await supabaseClient.auth.getUser();

            if (userError) {

                throw userError;
            }

            if (

                !isAdmin ||

                !userData.user ||

                userData.user.id !== adminUserId ||

                !(await checkAdminIdentity(userData.user))

            ) {

                throw new Error(

                    "登录状态或管理员权限已发生变化"
                );
            }

            if (!isAdmin) return;


            // ==============================
            // 执行云端事务恢复
            // ==============================

            setBackupButtonStatus(

                button,

                "正在恢复云端数据..."
            );

            const { data: result, error } =

                await supabaseClient.rpc(

                    "restore_music_backup",

                    {

                        backup_data: {
    app: backup.app,
    version: backup.version,
    source: backup.source,
    exportedAt: backup.exportedAt,
    data: backup.data
}

                    }
                );

            if (error) {

                throw error;
            }

            if (!result?.success) {

                throw new Error(

                    "未收到有效的恢复成功结果"
                );
            }


            // 如果恢复期间已经退出登录
            // 直接刷新网页，不显示私人数据

            if (!isAdmin) {

                location.reload();

                return;
            }


            // ==============================
            // 恢复成功
            // ==============================

            const alertDialog =
                document.getElementById("musicAlertDialog");


            // 显示自定义恢复成功弹窗

            showMusicAlert(

                "歌曲：" +
                result.songs + " 首\n" +

                "粉丝：" +
                result.fans + " 位\n" +

                "点歌记录：" +
                result.requests + " 条\n" +

                "待学歌曲：" +
                result.learning_songs + " 首\n" +

                "演唱记录：" +
                result.singing_records + " 条\n\n" +

                "关闭提示后将自动刷新网页。",

                "success",

                "云端数据恢复成功 ♡"
            );


            // 等待提示弹窗关闭

            if (alertDialog.open) {

                await new Promise(resolve => {

                    alertDialog.addEventListener(

                        "close",

                        resolve,

                        { once: true }
                    );
                });
            }


            // 刷新网页并重新读取云端数据

            location.reload();

        } catch (error) {

            if (isAdmin) {

                showMusicAlert(

                    "恢复操作出现错误：\n\n" +

                    error.message +

                    "\n\n请检查云端数据状态，" +

                    "并保留恢复前的安全备份。",

                    "error",

                    "云端恢复失败"
                );
            }

            console.error(error);

        } finally {

            button.title = originalTitle;

            event.target.value = "";

            setBackupOperating(false);
        }
    }
);


// ==============================
// 更新最近备份时间
// ==============================

function updateBackupTime() {

    let lastBackup = null;

    try {

        lastBackup = localStorage.getItem(

            "octaviaCloudLastBackup"
        );

    } catch (error) {

        console.warn(error);
    }

    const element =
        document.getElementById("lastBackupTime");

    if (!element) return;

    if (!isAdmin) {

        element.textContent = "";

        return;
    }

    element.textContent = lastBackup

        ? "本设备最近备份：" +

            new Date(lastBackup)
                .toLocaleString("zh-CN")

        : "本设备最近备份：尚未备份";
}


// ==============================
// 计算云端备份数据大小
// ==============================

function getMusicStorageSize(data) {

    const json =
        JSON.stringify(data);

    const totalBytes =
        new Blob([json]).size;

    return (totalBytes / 1024).toFixed(2);
}


// ==============================
// 查看云端数据状态
// ==============================

document.getElementById("dataStatusButton")
    .onclick = async () => {

        if (!isAdmin || backupOperating) {

            return;
        }

        setBackupOperating(true);

        const button =
            document.getElementById(

                "dataStatusButton"
            );

        const originalTitle = button.title;

        setBackupButtonStatus(

            button,

            "正在读取云端数据..."
        );

        try {

            const data =
                await getCloudBackupData();

            if (!isAdmin) return;

            let lastBackup = null;

            try {

                lastBackup = localStorage.getItem(

                    "octaviaCloudLastBackup"
                );

            } catch (error) {

                console.warn(error);
            }

            const backupTime = lastBackup

                ? new Date(lastBackup)
                    .toLocaleString("zh-CN")

                : "尚未备份";


            // 统计收藏歌曲

            const favoriteCount =
                data.songs.filter(

                    song => song.favorite

                ).length;


            // 统计已演唱点歌记录

            const sungRequestCount =
                data.requests.filter(

                    request => request.status === "sung"

                ).length;


            // 统计全部演唱记录

            const singingCount =

                data.singing_records.length +

                sungRequestCount;


            // ==============================
            // 自定义云端数据状态弹窗
            // ==============================

            showMusicAlert(

                "数据库：Supabase 云端\n\n" +

                "歌曲数量：" +
                data.songs.length + " 首\n" +

                "收藏歌曲：" +
                favoriteCount + " 首\n" +

                "粉丝数量：" +
                data.fans.length + " 位\n" +

                "点歌记录：" +
                data.requests.length + " 条\n" +

                "待学歌曲：" +
                data.learning_songs.length + " 首\n" +

                "演唱记录：" +
                singingCount + " 条\n\n" +

                "JSON 数据大小：" +
                getMusicStorageSize(data) + " KB\n\n" +

                "本设备最近备份：" +
                backupTime,

                "info",

                "云端数据状态 ♡"
            );

        } catch (error) {

            if (isAdmin) {

                showMusicAlert(

                    "读取云端数据失败：\n\n" +

                    error.message,

                    "error",

                    "读取失败"
                );
            }

            console.error(error);

        } finally {

            button.title = originalTitle;

            setBackupOperating(false);
        }
    };


// ==============================
// 登录状态变化时更新备份信息
// ==============================

const backupAccountObserver =
    new MutationObserver(() => {

        updateBackupTime();

        setBackupOperating(backupOperating);

        backupFileInput.disabled = !isAdmin;

        if (!isAdmin) {

            backupFileInput.value = "";
        }
    });

backupAccountObserver.observe(

    document.getElementById("accountStatus"),

    {

        childList: true,

        characterData: true,

        subtree: true
    }
);


// ==============================
// 初始化备份状态
// ==============================

updateBackupTime();

setBackupOperating(false);

// ==============================
// 33. 电脑端导航栏个性化同步
// ==============================

function updateDesktopBrand() {

    const logo =
        document.querySelector(".desktop-logo");

    const title =
        document.querySelector(".desktop-brand h2");

    const bio =
        document.querySelector(".desktop-brand p");

    const profileAvatar =
        document.getElementById("profileAvatar");

    // 同步云端音乐手记名称

    if (title) {

        title.textContent =
            musicSettings.musicTitle ||
            "SL.蔚娅Octavia的音乐手记";
    }

    // 同步个人简介

    if (bio) {

        bio.textContent =
            musicSettings.profileBio;
    }

    // 同步个人头像

    if (logo && profileAvatar) {

        const currentImage =
            profileAvatar.querySelector("img");

        logo.replaceChildren();

        if (currentImage) {

            const img =
                currentImage.cloneNode(true);

            img.style.width = "100%";

            img.style.height = "100%";

            img.style.objectFit = "cover";

            img.style.borderRadius = "50%";

            logo.appendChild(img);

        } else {

            logo.textContent = "♫";
        }
    }
}


// ==============================
// 监听个人信息及头像变化
// ==============================

const desktopProfileObserver =
    new MutationObserver(() => {

        updateDesktopBrand();
    });


// 监听个人头像变化

desktopProfileObserver.observe(

    document.getElementById("profileAvatar"),

    {

        childList: true,

        subtree: true,

        attributes: true
    }
);


// 监听歌单名称变化

desktopProfileObserver.observe(

    document.getElementById("homeMusicTitle"),

    {

        childList: true,

        characterData: true,

        subtree: true
    }
);


// 监听个人简介变化

desktopProfileObserver.observe(

    document.getElementById("profileBio"),

    {

        childList: true,

        characterData: true,

        subtree: true
    }
);


// 初始化电脑端导航栏

updateDesktopBrand();


// ==============================
// 管理员登录与身份验证
// ==============================

const adminDialog =
    document.getElementById("adminLoginDialog");


// 打开登录弹窗

document.getElementById("adminLoginButton")
    .onclick = () => {

        document.getElementById("adminLoginForm")
            .reset();

        document.getElementById("adminLoginMessage")
            .textContent = "";

        adminDialog.showModal();
    };


// 关闭登录弹窗

document.getElementById("cancelAdminLogin")
    .onclick = () => {

        adminDialog.close();
    };


// ==============================
// 检查管理员身份
// ==============================

async function checkAdminIdentity(user) {

    if (!user) return false;

    const { data, error } =
        await supabaseClient
            .from("admins")
            .select("user_id")
            .eq("user_id", user.id)
            .maybeSingle();

    if (error) {

        throw error;
    }

    return Boolean(data);
}


// ==============================
// 提交登录表单
// 支持用户名及原有邮箱登录
// ==============================

document.getElementById("adminLoginForm")
    .addEventListener("submit", async event => {

        event.preventDefault();

        const username = document
            .getElementById("adminEmail")
            .value.trim();

        const password = document
            .getElementById("adminPassword")
            .value;

        const message =
            document.getElementById("adminLoginMessage");

        const button =
            document.getElementById("confirmAdminLogin");


        // 防止重复提交

        if (button.disabled) return;


        // 检查输入内容

        if (!username || !password) {

            message.textContent =
                "请输入用户名和密码";

            return;
        }


        // 用户名自动转换为后台邮箱
        // 同时兼容原有完整邮箱登录

        let email;

        if (username.includes("@")) {

            email = username.toLowerCase();

        } else {

            if (!/^[a-zA-Z0-9._-]+$/.test(username)) {

                message.textContent =
                    "用户名只能包含字母、数字、下划线、点和连字符";

                return;
            }

            email =
                username.toLowerCase() + "@example.com";
        }


        button.disabled = true;

        message.textContent = "正在验证身份...";

        isAdmin = false;

        try {

            const { data, error } =
                await supabaseClient.auth
                    .signInWithPassword({

                        email: email,

                        password: password
                    });

            if (error) {

                throw new Error(
                    "登录失败，请检查用户名和密码"
                );
            }


            // 检查管理员名单

            isAdmin =
                await checkAdminIdentity(data.user);

            if (!isAdmin) {

                throw new Error(
                    "该账号没有管理员权限"
                );
            }


            // 登录成功

            message.textContent = "登录成功 ♡";

            document.getElementById("adminPassword")
                .value = "";

            adminDialog.close();


            // 更新账号显示

            updateAccountStatus();

            console.log(
                "管理员身份验证成功 ♡"
            );

        } catch (error) {

            isAdmin = false;

            await supabaseClient.auth.signOut();

            updateAccountStatus();

            message.textContent =
                error.message;

        } finally {

            button.disabled = false;
        }
    });


// ==============================
// 登录状态管理
// ==============================

// 更新账号状态显示

function updateAccountStatus() {

    document.getElementById("accountStatus")
        .textContent = isAdmin

            ? "管理员模式"

            : "访客模式";

    document.getElementById("accountDescription")
        .textContent = isAdmin

            ? "拥有音乐手记管理权限"

            : "当前可浏览公开歌单、点歌及切换主题";

    document.getElementById("adminLoginButton")
        .hidden = isAdmin;

    document.getElementById("adminLogoutButton")
        .hidden = !isAdmin;
}


// ==============================
// 清理管理员私人数据
// ==============================

function clearAdminPrivateData() {

    // 使之前尚未完成的数据加载失效

    songLoadVersion++;

    requestLoadVersion++;

    learningLoadVersion++;

    singingLoadVersion++;


    // 清空浏览器内存中的私人数据

    requests = [];

    fans = [];

    learningSongs = [];

    singingRecords = [];


    // 歌单仅保留公开信息

    songs = songs.map(song => ({

        id: song.id,

        name: song.name,

        artist: song.artist,

        style: song.style
    }));


    // 恢复默认筛选状态

    favoritesOnly = false;

    currentCategory = "全部";

    categoryMode = "style";

    currentLearnSource = "all";

    editingSongId = null;

    editingLearnId = null;


    // 清理搜索及输入记录

    const inputIds = [

        "searchInput",

        "requestSearch",

        "fanSearch",

        "learnSearch",

        "fanName",

        "learnFan",

        "musicPromptInput",

        "adminPassword"
    ];

    inputIds.forEach(id => {

        const element =
            document.getElementById(id);

        if (element) {

            element.value = "";
        }
    });


    // 清理管理员表单

    const formIds = [

        "songForm",

        "requestForm",

        "learnForm",

        "musicPromptForm"
    ];

    formIds.forEach(id => {

        const form =
            document.getElementById(id);

        if (form) {

            form.reset();
        }
    });


    // 清理私人列表及下拉选项

    const privateContainers = [

        "requestList",

        "fanList",

        "fanDetail",

        "learnList",

        "fanNames",

        "songArtistNames",

        "artistNames",

        "extraSongArtists",

        "extraLearnArtists",

        "requestSong"
    ];

    privateContainers.forEach(id => {

        const element =
            document.getElementById(id);

        if (element) {

            element.replaceChildren();
        }
    });


    // 关闭所有已打开的弹窗

    document.querySelectorAll("dialog[open]")
        .forEach(dialog => {

            dialog.close();
        });


    // 清理弹窗中残留的私人信息

    const promptMessage =
        document.getElementById("musicPromptMessage");

    if (promptMessage) {

        promptMessage.textContent = "";
    }

    const alertMessage =
        document.getElementById("musicAlertMessage");

    if (alertMessage) {

        alertMessage.textContent = "";
    }


    // 恢复默认分类选择

    const categorySelect =
        document.getElementById("categoryMode");

    if (categorySelect) {

        categorySelect.value = "style";
    }


    // 更新页面显示

    updateFavoriteButton();

    updateRequestCounts();

    renderCategories();

    renderSongs();

    renderRequests();

    renderFans();

    renderLearningSongs();

    clearSingingStatistics();


    // 返回公开歌单

    showPage("home");
}


// ==============================
// 退出登录
// ==============================

document.getElementById("adminLogoutButton")
    .onclick = async () => {

        const button =
            document.getElementById(
                "adminLogoutButton"
            );

        if (button.disabled) return;

        const originalText =
            button.textContent;

        button.disabled = true;

        button.textContent = "退出中...";

        try {

            const { error } =
                await supabaseClient.auth.signOut();

            if (error) {

                throw error;
            }


            // 取消管理员身份

            isAdmin = false;


            // 清理私人数据

            clearAdminPrivateData();


            // 更新账号及界面状态

            updateAccountStatus();


            // 恢复访客主题

            restoreMusicTheme();


            // 显示退出成功提示

            showMusicAlert(

                "已退出管理员账号，当前为访客模式。",

                "success",

                "退出成功 ♡"
            );

        } catch (error) {

            console.error(

                "退出登录操作失败：",

                error
            );

            if (!isAdmin) {

                updateAccountStatus();

                location.reload();

                return;
            }

            showMusicAlert(

                "退出失败，请重试。",

                "error",

                "退出失败"
            );

        } finally {

            button.disabled = false;

            button.textContent = originalText;
        }
    };


// ==============================
// 恢复上次登录状态
// ==============================

async function restoreAdminSession() {

    try {

        const { data, error } =
            await supabaseClient.auth.getSession();

        if (error) {

            throw error;
        }

        const user =
            data.session?.user;

        isAdmin =
            await checkAdminIdentity(user);

        if (user && !isAdmin) {

            await supabaseClient.auth.signOut();
        }

    } catch (error) {

        isAdmin = false;

        console.error(

            "恢复登录状态失败：",

            error.message
        );
    }

    updateAccountStatus();
}


// 页面加载完成后恢复登录状态

window.addEventListener(

    "DOMContentLoaded",

    restoreAdminSession
);


// ==============================
// 34. 自动加载云端歌单
// 保留原有数据，无闪烁更新
// ==============================

let songLoadVersion = 0;


// 比较云端数据是否发生变化

function hasCloudDataChanged(oldData, newData) {

    return JSON.stringify(oldData) !==
        JSON.stringify(newData);
}


// 自动加载云端歌单

async function loadCloudSongs() {

    const version = ++songLoadVersion;

    const adminAtStart = isAdmin;

    try {

        // 保留当前歌单，后台读取最新数据

        const cloudSongs = await fetchCloudSongs();


        // 防止旧请求覆盖最新数据

        if (

            version !== songLoadVersion ||

            adminAtStart !== isAdmin

        ) {

            return;
        }


        // 检查数据是否发生变化

        const changed = hasCloudDataChanged(

            songs,

            cloudSongs
        );


        // 更新云端歌单数据

        songs = cloudSongs;


        // 游客不能使用私人收藏筛选

        if (!isAdmin) {

            favoritesOnly = false;
        }


        // 仅在数据发生变化时更新界面

        if (changed) {

            renderCategories();

            renderSongs();

            if (isAdmin) {

                renderForgottenSongs();

                renderStatistics();
            }
        }


        console.log(

            "云端歌单同步成功 ♡",

            songs.length,

            "首歌曲"
        );

    } catch (error) {

        if (

            version !== songLoadVersion ||

            adminAtStart !== isAdmin

        ) {

            return;
        }

        console.error(

            "云端歌单加载失败：",

            error
        );


        // 已有歌单继续显示，不清空页面

        if (songs.length === 0) {

            songList.textContent =

                "歌单加载失败，请稍后重试。";
        }
    }
}


// 首次打开网页时加载

window.addEventListener(

    "DOMContentLoaded",

    loadCloudSongs
);


// 登录或退出时重新加载

const cloudSongsObserver =
    new MutationObserver(() => {

        loadCloudSongs();
    });

cloudSongsObserver.observe(

    document.getElementById("accountStatus"),

    {

        childList: true,

        characterData: true,

        subtree: true
    }
);


// ==============================
// 35. 自动加载云端粉丝及点歌记录
// 保留原有列表，无闪烁更新
// ==============================

let requestLoadVersion = 0;

async function loadCloudRequests() {

    const version = ++requestLoadVersion;


    // 游客不读取私人数据

    if (!isAdmin) {

        fans = [];

        requests = [];

        updateRequestCounts();

        renderFans();

        renderRequests();

        renderSongs();

        document.getElementById("fanDetail")
            .replaceChildren();

        return;
    }

    try {

        // 后台读取云端数据
        // 不提前清空当前列表

        const result = await fetchCloudRequests();


        // 防止退出登录后重新显示私人数据

        if (

            !isAdmin ||

            version !== requestLoadVersion

        ) {

            return;
        }


        // 检查粉丝及点歌数据是否变化

        const fansChanged = hasCloudDataChanged(

            fans,

            result.fans
        );

        const requestsChanged = hasCloudDataChanged(

            requests,

            result.requests
        );


        // 保存最新云端数据

        fans = result.fans;

        requests = result.requests;


        // 仅更新发生变化的内容

        if (fansChanged || requestsChanged) {

            updateRequestCounts();

            renderFans();

            renderRequests();

            renderSongs();

            renderProfile();

            renderForgottenSongs();

            renderStatistics();
        }


        console.log(

            "云端粉丝同步成功 ♡",

            fans.length,

            "位粉丝"
        );

        console.log(

            "云端点歌同步成功 ♡",

            requests.length,

            "条记录"
        );

    } catch (error) {

        if (

            !isAdmin ||

            version !== requestLoadVersion

        ) {

            return;
        }


        // 同步失败时保留现有数据

        console.error(

            "云端粉丝及点歌加载失败：",

            error
        );
    }
}


// 首次打开网页时加载

window.addEventListener(

    "DOMContentLoaded",

    loadCloudRequests
);


// 登录及退出时重新加载

const cloudRequestsObserver =
    new MutationObserver(() => {

        loadCloudRequests();
    });

cloudRequestsObserver.observe(

    document.getElementById("accountStatus"),

    {

        childList: true,

        characterData: true,

        subtree: true
    }
);


// ==============================
// 36. 自动加载云端待学歌曲
// 保留筛选条件及编辑状态
// ==============================

let learningLoadVersion = 0;

async function loadCloudLearningSongs() {

    const version = ++learningLoadVersion;


    // 游客不读取私人待学数据

    if (!isAdmin) {

        learningSongs = [];

        currentLearnSource = "all";

        editingLearnId = null;

        renderLearningSongs();

        document.getElementById("learnCount")
            .textContent = "0";

        document.getElementById("learnList")
            .replaceChildren();

        const dialog =
            document.getElementById("learnDialog");

        if (dialog.open) {

            dialog.close();
        }

        document.getElementById("learnForm")
            .reset();

        return;
    }

    try {

        // 保留原有数据及筛选状态

        const result =
            await fetchCloudLearningSongs();


        // 防止退出登录后重新加载私人数据

        if (

            !isAdmin ||

            version !== learningLoadVersion

        ) {

            return;
        }


        // 检查待学数据是否发生变化

        const changed = hasCloudDataChanged(

            learningSongs,

            result
        );


        // 更新最新数据

        learningSongs = result;


        // 数据发生变化才重新渲染

        if (changed) {

            renderLearningSongs();

            renderProfile();

            renderStatistics();
        }


        console.log(

            "云端待学歌曲同步成功 ♡",

            learningSongs.length,

            "首歌曲"
        );

    } catch (error) {

        if (

            !isAdmin ||

            version !== learningLoadVersion

        ) {

            return;
        }

        console.error(

            "云端待学歌曲加载失败：",

            error
        );


        // 已有待学歌曲继续显示

        if (learningSongs.length === 0) {

            document.getElementById("learnList")
                .textContent =

                    "待学歌曲加载失败，请稍后重试。";
        }
    }
}


// 首次打开网页时加载

window.addEventListener(

    "DOMContentLoaded",

    loadCloudLearningSongs
);


// 登录及退出时重新加载

const cloudLearningObserver =
    new MutationObserver(() => {

        loadCloudLearningSongs();
    });

cloudLearningObserver.observe(

    document.getElementById("accountStatus"),

    {

        childList: true,

        characterData: true,

        subtree: true
    }
);


// ==============================
// 37. 自动加载云端演唱记录
// 无闪烁同步演唱统计
// ==============================

let singingLoadVersion = 0;

async function loadCloudSingingRecords() {

    const version = ++singingLoadVersion;


    // 游客不读取私人演唱数据

    if (!isAdmin) {

        singingRecords = [];

        renderSongs();

        renderForgottenSongs();

        renderStatistics();

        return;
    }

    try {

        // 后台读取最新演唱记录

        const result =
            await fetchCloudSingingRecords();


        // 防止退出登录后返回私人记录

        if (

            !isAdmin ||

            version !== singingLoadVersion

        ) {

            return;
        }


        // 检查演唱记录是否发生变化

        const changed = hasCloudDataChanged(

            singingRecords,

            result
        );


        // 更新演唱记录

        singingRecords = result;


        // 仅在数据变化时刷新相关界面

        if (changed) {

            // 更新首页歌曲最近演唱日期

            renderSongs();


            // 更新许久未唱列表

            renderForgottenSongs();


            // 更新演唱统计及排行榜

            renderStatistics();

            renderProfile();
        }


        console.log(

            "云端演唱记录同步成功 ♡",

            singingRecords.length,

            "条记录"
        );

    } catch (error) {

        if (

            !isAdmin ||

            version !== singingLoadVersion

        ) {

            return;
        }


        // 同步失败时保留原来的演唱记录

        console.error(

            "云端演唱记录加载失败：",

            error
        );
    }
}


// 首次打开网页时加载

window.addEventListener(

    "DOMContentLoaded",

    loadCloudSingingRecords
);


// 登录及退出时自动更新

const cloudSingingObserver =
    new MutationObserver(() => {

        loadCloudSingingRecords();
    });

cloudSingingObserver.observe(

    document.getElementById("accountStatus"),

    {

        childList: true,

        characterData: true,

        subtree: true
    }
);

// ==============================
// 38. 游客主题配色切换
// ==============================

const guestThemeDialog =
    document.getElementById("guestThemeDialog");

const guestThemeOptions =
    document.getElementById("guestThemeOptions");


// ==============================
// 生成游客主题色卡
// ==============================

function renderGuestThemeOptions() {

    guestThemeOptions.replaceChildren();

    // 读取管理员页面的九套马卡龙主题

    document.querySelectorAll(
        "#themeOptions button[data-theme]"
    ).forEach(originalButton => {

        const themeName =
            originalButton.dataset.theme;

        if (!isValidMusicTheme(themeName)) {

            return;
        }

        // 复制管理员页面的主题色卡及名称

        const button =
            originalButton.cloneNode(true);

        button.removeAttribute("id");

        button.type = "button";

        button.disabled = false;

        button.classList.toggle(

            "selected",

            currentMusicTheme === themeName
        );

        // 游客选择个人主题

        button.onclick = async () => {

            if (isAdmin) return;

            await selectMusicTheme(themeName);
        };

        guestThemeOptions.appendChild(button);
    });
}


// ==============================
// 打开游客主题弹窗
// ==============================

document.getElementById("guestThemeButton")
    .onclick = () => {

        if (isAdmin) return;

        renderGuestThemeOptions();

        guestThemeDialog.showModal();
    };


// ==============================
// 关闭游客主题弹窗
// ==============================

document.getElementById("closeGuestTheme")
    .onclick = () => {

        guestThemeDialog.close();
    };


// ==============================
// 恢复网站默认主题
// ==============================

document.getElementById("resetGuestTheme")
    .onclick = () => {

        if (isAdmin) return;

        resetGuestMusicTheme();

        renderGuestThemeOptions();
    };

// ==============================
// 登录后自动关闭游客主题弹窗
// ==============================

const guestThemeAccountObserver =
    new MutationObserver(() => {

        if (isAdmin && guestThemeDialog.open) {

            guestThemeDialog.close();
        }
    });

guestThemeAccountObserver.observe(

    document.getElementById("accountStatus"),

    {

        childList: true,

        characterData: true,

        subtree: true
    }
);

// ==============================
// 39. 自动加载云端网站配置
// 无闪烁同步头像、资料及主题
// ==============================

let settingsLoadVersion = 0;

let cloudSettingsInitialized = false;

let settingsLastAdminState = null;


async function loadCloudMusicSettings() {

    const version = ++settingsLoadVersion;

    const adminAtStart = isAdmin;

    try {

        // ==============================
        // 后台读取云端公开配置
        // 保留当前页面显示
        // ==============================

        const result =
            await fetchCloudMusicSettings();


        // 防止旧请求覆盖新配置

        if (

            version !== settingsLoadVersion ||

            adminAtStart !== isAdmin

        ) {

            return;
        }


        // 检查云端配置是否有效

        if (!result) {

            throw new Error("未读取到网站配置");
        }


        // ==============================
        // 判断是否首次加载
        // ==============================

        const firstLoad =
            !cloudSettingsInitialized;


        // 判断管理员登录状态是否变化

        const accountChanged =

            settingsLastAdminState !== isAdmin;


        // ==============================
        // 比较个人资料是否发生变化
        // ==============================

        const profileChanged =

            firstLoad ||

            hasCloudDataChanged(

                musicSettings,

                result
            );


        // ==============================
        // 比较头像是否发生变化
        // ==============================

        const avatarChanged =

            firstLoad ||

            musicSettings.avatar !== result.avatar;


        // ==============================
        // 比较主题是否发生变化
        // ==============================

        const themeChanged =

            firstLoad ||

            musicSettings.theme !== result.theme;


        // ==============================
        // 更新网站配置数据
        // ==============================

        musicSettings = result;


        // ==============================
        // 同步个人资料
        // ==============================

        if (profileChanged || accountChanged) {

            renderProfile();
        }


        // ==============================
        // 仅在头像发生变化时重新显示
        // ==============================

        if (avatarChanged) {

            displayAvatar(

                musicSettings.avatar
            );
        }


        // ==============================
        // 同步头像操作权限
        // ==============================

        if (accountChanged) {

            updateAvatarPermission();
        }


        // ==============================
        // 同步网站主题
        // 保留游客个人主题设置
        // ==============================

        if (themeChanged || accountChanged) {

            restoreMusicTheme();


            // 如果游客主题弹窗正在打开
            // 同步更新主题选中状态

            if (guestThemeDialog.open) {

                renderGuestThemeOptions();
            }
        }


        // ==============================
        // 记录当前加载状态
        // ==============================

        cloudSettingsInitialized = true;

        settingsLastAdminState = isAdmin;


        // 仅在配置发生变化时输出同步提示

        if (

            profileChanged ||

            avatarChanged ||

            themeChanged ||

            accountChanged

        ) {

            console.log(

                "云端网站配置同步成功 ♡"
            );
        }

    } catch (error) {

        if (

            version !== settingsLoadVersion ||

            adminAtStart !== isAdmin

        ) {

            return;
        }


        // 同步失败时保留当前网站配置
        // 不清空头像、资料及主题

        console.error(

            "云端网站配置加载失败：",

            error
        );
    }
}


// ==============================
// 首次打开网页时自动加载
// ==============================

window.addEventListener(

    "DOMContentLoaded",

    loadCloudMusicSettings
);


// ==============================
// 登录及退出时重新读取配置
// ==============================

const cloudSettingsObserver =
    new MutationObserver(() => {

        loadCloudMusicSettings();
    });

cloudSettingsObserver.observe(

    document.getElementById("accountStatus"),

    {

        childList: true,

        characterData: true,

        subtree: true
    }
);
// ==============================
// 40. 多歌手识别与处理
// ==============================

function getSongArtists(artist) {

    return [...new Set(

        String(artist || "")

            .split(/[\/／、,，;；&＆]+/)

            .map(name => name.trim())

            .filter(name => name !== "")

    )];
}


// 统一歌手名称显示格式

function formatSongArtists(artist) {

    return getSongArtists(artist).join(" / ");
}

// ==============================
// 41. 全局自定义提示弹窗
// ==============================

const musicAlertDialog =
    document.getElementById("musicAlertDialog");

const musicAlertIcon =
    document.getElementById("musicAlertIcon");

const musicAlertTitle =
    document.getElementById("musicAlertTitle");

const musicAlertMessage =
    document.getElementById("musicAlertMessage");


// ==============================
// 自动识别提示类型
// ==============================

function getMusicAlertType(message) {

    if (/失败|错误|异常|无法/.test(message)) {

        return "error";
    }

    if (/成功|已保存|已删除|已完成|已生成|已取消收藏|已退出/.test(message)) {

        return "success";
    }

    if (/请|仅管理员|权限|不能为空|不存在|至少|必须/.test(message)) {

        return "warning";
    }

    return "info";
}


// ==============================
// 显示自定义提示弹窗
// ==============================

function showMusicAlert(
    message,
    type = "auto",
    title = null
) {

    // 统一转换提示内容

    message = String(message ?? "");


    // 自动判断提示类型

    if (type === "auto") {

        type = getMusicAlertType(message);
    }


    // ==============================
    // 四种提示类型
    // ==============================

    const alertTypes = {

        success: {

            icon: "✓",

            title: "操作成功 ♡"
        },

        error: {

            icon: "!",

            title: "操作失败"
        },

        warning: {

            icon: "!",

            title: "温馨提示 ♡"
        },

        info: {

            icon: "♡",

            title: "音乐手记"
        }
    };

    const config =
        alertTypes[type] || alertTypes.info;


    // 设置提示图标

    musicAlertIcon.textContent =
        config.icon;


    // 设置提示标题

    musicAlertTitle.textContent =
        title || config.title;


    // 设置提示内容

    musicAlertMessage.textContent =
        message;


    // 设置提示类型

    musicAlertDialog.dataset.type = type;


    // 显示居中弹窗

    if (!musicAlertDialog.open) {

        musicAlertDialog.showModal();
    }
}


// ==============================
// 点击确定关闭弹窗
// ==============================

document.getElementById("musicAlertConfirm")
    .onclick = () => {

        musicAlertDialog.close();
    };

    // ==============================
// 42. 全局自定义输入及确认弹窗
// ==============================

const musicPromptDialog =
    document.getElementById("musicPromptDialog");

const musicPromptTitle =
    document.getElementById("musicPromptTitle");

const musicPromptMessage =
    document.getElementById("musicPromptMessage");

const musicPromptInput =
    document.getElementById("musicPromptInput");

const musicPromptForm =
    document.getElementById("musicPromptForm");

const musicPromptConfirm =
    document.getElementById("musicPromptConfirm");

const musicPromptCancel =
    document.getElementById("musicPromptCancel");

let musicPromptResolve = null;

let musicPromptMode = "text";


// ==============================
// 显示自定义输入弹窗
// ==============================

function showMusicPrompt(

    message,

    defaultValue = "",

    options = {}

) {

    if (musicPromptDialog.open) {

        return Promise.resolve(null);
    }

    return new Promise(resolve => {

        musicPromptResolve = resolve;

        musicPromptMode =
            options.type || "text";


        // 设置标题及说明

        musicPromptTitle.textContent =
            options.title || "音乐手记 ♡";

        musicPromptMessage.textContent =
            message;


        // 设置输入框类型

        musicPromptInput.type =

            musicPromptMode === "date"

                ? "date"

                : "text";


        // 确认弹窗不需要输入框

        const isConfirm =
            musicPromptMode === "confirm";

        musicPromptInput.hidden = isConfirm;

        musicPromptInput.style.display =

            isConfirm ? "none" : "block";

        musicPromptInput.required = !isConfirm;

        musicPromptInput.disabled = isConfirm;


        // 设置输入内容

        musicPromptInput.value =
            defaultValue;

        musicPromptInput.placeholder =

            options.placeholder || "请输入内容";


        // 设置日期范围

        musicPromptInput.removeAttribute("min");

        musicPromptInput.removeAttribute("max");

        if (musicPromptMode === "date") {

            if (options.min) {

                musicPromptInput.min = options.min;
            }

            if (options.max) {

                musicPromptInput.max = options.max;
            }
        }


        // 设置按钮文字

        musicPromptConfirm.textContent =
            options.confirmText || "确定";

        musicPromptCancel.textContent =
            options.cancelText || "取消";


        // 显示弹窗

        musicPromptDialog.showModal();


        // 自动聚焦

        if (isConfirm) {

            musicPromptCancel.focus();

        } else {

            musicPromptInput.focus();

            if (musicPromptMode === "text") {

                musicPromptInput.select();
            }
        }
    });
}


// ==============================
// 结束输入并返回结果
// ==============================

function finishMusicPrompt(value) {

    const resolve = musicPromptResolve;

    musicPromptResolve = null;

    if (musicPromptDialog.open) {

        musicPromptDialog.close();
    }

    if (resolve) {

        resolve(value);
    }
}


// ==============================
// 点击确定
// ==============================

musicPromptForm.addEventListener(

    "submit",

    event => {

        event.preventDefault();

        if (musicPromptMode === "confirm") {

            finishMusicPrompt(true);

            return;
        }

        const value =
            musicPromptInput.value.trim();

        if (!value) {

            musicPromptInput.focus();

            return;
        }

        finishMusicPrompt(value);
    }
);


// ==============================
// 点击取消
// ==============================

musicPromptCancel.onclick = () => {

    finishMusicPrompt(null);
};


// ==============================
// 按 ESC 取消
// ==============================

musicPromptDialog.addEventListener(

    "cancel",

    event => {

        event.preventDefault();

        finishMusicPrompt(null);
    }
);


// ==============================
// 处理其他方式关闭弹窗
// ==============================

musicPromptDialog.addEventListener(

    "close",

    () => {

        if (!musicPromptDialog.open &&
            musicPromptResolve) {

            const resolve =
                musicPromptResolve;

            musicPromptResolve = null;

            resolve(null);
        }
    }
);


// ==============================
// 自定义确认弹窗
// ==============================

async function showMusicConfirm(

    message,

    title = "温馨提示 ♡",

    confirmText = "确定"

) {

    const result = await showMusicPrompt(

        message,

        "",

        {
            type: "confirm",

            title: title,

            confirmText: confirmText,

            cancelText: "取消"
        }
    );

    return result === true;
}

// ==============================
// 43. Supabase Realtime 实时自动同步
// 无需刷新网页
// ==============================

let musicRealtimeChannel = null;

let musicSyncTimer = null;

let musicSyncRunning = false;

let musicSyncPending = false;


// ==============================
// 安排后台同步任务
// ==============================

function scheduleMusicSync(delay = 350) {

    musicSyncPending = true;

    clearTimeout(musicSyncTimer);

    musicSyncTimer = setTimeout(() => {

        runMusicRealtimeSync();

    }, delay);
}


// ==============================
// 执行云端自动同步
// ==============================

async function runMusicRealtimeSync() {

    // 防止多个同步任务同时执行

    if (musicSyncRunning) return;

    if (!musicSyncPending) return;


    // 网络离线时保留当前页面

    if (!navigator.onLine) return;


    musicSyncRunning = true;

    musicSyncPending = false;

    const adminAtStart = isAdmin;

    try {

        // ==============================
        // 游客及管理员均可同步公开数据
        // ==============================

        const tasks = [

            loadCloudSongs(),

            loadCloudMusicSettings()
        ];


        // ==============================
        // 仅管理员同步私人数据
        // ==============================

        if (adminAtStart) {

            tasks.push(

                loadCloudRequests(),

                loadCloudLearningSongs(),

                loadCloudSingingRecords()
            );
        }


        // 并行读取最新云端数据

        const results =
            await Promise.allSettled(tasks);


        // 检查登录状态是否发生变化

        if (adminAtStart !== isAdmin) {

            musicSyncPending = true;

            return;
        }


        // 检查同步任务异常

        results.forEach(result => {

            if (result.status === "rejected") {

                console.error(

                    "实时同步任务失败：",

                    result.reason
                );
            }
        });

        console.log(

            "云端实时同步任务完成 ♡"
        );

    } catch (error) {

        console.error(

            "实时同步失败：",

            error
        );

    } finally {

        musicSyncRunning = false;


        // 如果同步期间又有新数据
        // 自动执行下一轮同步

        if (musicSyncPending) {

            scheduleMusicSync(350);
        }
    }
}


// ==============================
// 建立 Supabase 实时订阅
// ==============================

function startMusicRealtime() {

    // 防止重复创建实时订阅

    if (musicRealtimeChannel) return;


    musicRealtimeChannel = supabaseClient

        .channel("octavia-music-realtime")

        .on(

            "postgres_changes",

            {

                event: "UPDATE",

                schema: "public",

                table: "music_sync",

                filter: "id=eq.1"
            },

            payload => {

                console.log(

                    "收到云端更新通知 ♡",

                    payload.new?.version
                );


                // 合并短时间内的多次更新通知

                scheduleMusicSync(350);
            }
        )

        .subscribe((status, error) => {

            if (status === "SUBSCRIBED") {

                console.log(

                    "实时同步连接成功 ♡"
                );


                // 首次连接或重新连接后
                // 自动读取最新数据

                scheduleMusicSync(0);

            } else if (

                status === "CHANNEL_ERROR" ||

                status === "TIMED_OUT" ||

                status === "CLOSED"

            ) {

                console.warn(

                    "实时同步连接状态：",

                    status,

                    error
                );
            }
        });
}


// ==============================
// 网页首次打开时启动实时同步
// ==============================

window.addEventListener(

    "DOMContentLoaded",

    startMusicRealtime
);


// ==============================
// 网络恢复时自动同步
// ==============================

window.addEventListener("online", () => {

    console.log(

        "网络已恢复，正在同步云端数据 ♡"
    );

    startMusicRealtime();

    scheduleMusicSync(0);
});


// ==============================
// 返回网页时自动检查最新数据
// ==============================

document.addEventListener(

    "visibilitychange",

    () => {

        if (

            document.visibilityState === "visible"

        ) {

            scheduleMusicSync(0);
        }
    }
);


// ==============================
// 浏览器恢复焦点时自动同步
// ==============================

window.addEventListener("focus", () => {

    scheduleMusicSync(200);
});


// ==============================
// 定期备用同步
// 防止移动端休眠或遗漏实时通知
// ==============================

setInterval(() => {

    if (

        navigator.onLine &&

        document.visibilityState === "visible"

    ) {

        scheduleMusicSync(0);
    }

}, 60000);